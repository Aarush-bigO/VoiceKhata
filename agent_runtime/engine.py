"""Decoupled 4-loop asyncio runtime for sub-second computer-use agents.

Solves four systems bottlenecks that break naive sequential screenshot loops:
1. Backpressure: 30 FPS screen producer vs slower VLM consumer via a single-slot
   latest-frame overwrite buffer (stale frames are dropped instead of queued).
2. Stale UI guard: every action carries the exact UI fingerprint and intent
   revision it was planned against; execute() re-verifies both before acting.
3. Mid-sentence barge-in: incoming voice intent chunks bump the revision and
   trip a cancel event so in-flight inference aborts immediately.
4. Credit efficiency: a fast perceptual fingerprint diff gate skips model
   calls whenever the screen and user intent are unchanged.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Protocol


def perceptual_fingerprint(payload: bytes) -> str:
    """Compute a fast deterministic 64-bit hex fingerprint for UI state diffing.

    In production this swaps cleanly to an 8x8 dHash on downscaled grayscale
    frames or a DOM accessibility-tree hash. Using SHA-256 truncated to 16 hex
    chars keeps the reference runtime dependency-free and deterministic.
    """
    return hashlib.sha256(payload).hexdigest()[:16]


@dataclass(frozen=True)
class Frame:
    """A single screen observation with its perceptual UI hash."""

    frame_id: int
    timestamp_ms: float
    payload: bytes
    ui_hash: str
    layout_version: int
    target_coords: tuple[int, int]
    action_label: str = "click"

    @classmethod
    def from_state(
        cls,
        frame_id: int,
        payload: bytes,
        layout_version: int,
        target_coords: tuple[int, int],
        action_label: str = "click",
    ) -> Frame:
        return cls(
            frame_id=frame_id,
            timestamp_ms=time.monotonic() * 1000.0,
            payload=payload,
            ui_hash=perceptual_fingerprint(payload),
            layout_version=layout_version,
            target_coords=target_coords,
            action_label=action_label,
        )


@dataclass(frozen=True)
class IntentChunk:
    """A streaming STT chunk from the microphone loop."""

    text: str
    is_final: bool = False
    is_barge_in: bool = False
    timestamp_ms: float = field(default_factory=lambda: time.monotonic() * 1000.0)


@dataclass
class IntentState:
    """Mutable intent register shared between listen(), infer(), and execute()."""

    text: str = ""
    revision: int = 0
    is_final: bool = False
    updated_at_ms: float = 0.0

    def update(self, chunk: IntentChunk) -> int:
        if chunk.is_barge_in:
            self.text = chunk.text
        else:
            self.text = f"{self.text} {chunk.text}".strip() if not chunk.is_final else chunk.text
        self.revision += 1
        self.is_final = chunk.is_final
        self.updated_at_ms = chunk.timestamp_ms
        return self.revision


@dataclass(frozen=True)
class ActionCommand:
    """A single streamed executable command bound to source frame and intent."""

    command_id: str
    action: str
    x: int
    y: int
    source_frame_id: int
    source_ui_hash: str
    source_intent_rev: int
    emitted_at_ms: float
    planned_at_frame_ms: float


class LatestFrameSlot:
    """Single-slot overwrite buffer that enforces drop-oldest backpressure."""

    def __init__(self) -> None:
        self._frame: Frame | None = None
        self.frames_seen: int = 0
        self.frames_dropped: int = 0

    def replace(self, frame: Frame) -> bool:
        """Store frame as the latest observation.

        Returns True if the previous unconsumed frame was dropped.
        """
        self.frames_seen += 1
        dropped = self._frame is not None
        if dropped:
            self.frames_dropped += 1
        self._frame = frame
        return dropped

    def peek(self) -> Frame | None:
        return self._frame

    def take(self) -> Frame | None:
        frame = self._frame
        self._frame = None
        return frame


@dataclass
class AgentMetrics:
    """Telemetry captured across a full observe/listen/infer/execute run."""

    mode: str
    frames_seen: int = 0
    frames_changed: int = 0
    frames_skipped_unchanged: int = 0
    frames_dropped: int = 0
    model_calls: int = 0
    model_calls_cancelled: int = 0
    actions_executed: int = 0
    stale_ui_aborted: int = 0
    superseded_intent_aborted: int = 0
    action_latencies_ms: list[float] = field(default_factory=list)
    barge_in_cancel_latencies_ms: list[float] = field(default_factory=list)
    event_log: list[dict[str, object]] = field(default_factory=list)

    @property
    def credits_saved_pct(self) -> float:
        if self.frames_seen == 0:
            return 0.0
        return round((1.0 - (self.model_calls / self.frames_seen)) * 100.0, 2)

    def percentile(self, p: float) -> float:
        if not self.action_latencies_ms:
            return 0.0
        ordered = sorted(self.action_latencies_ms)
        idx = min(len(ordered) - 1, int(round((p / 100.0) * (len(ordered) - 1))))
        return round(ordered[idx], 2)

    def summary(self) -> dict[str, object]:
        return {
            "mode": self.mode,
            "frames_seen": self.frames_seen,
            "frames_changed": self.frames_changed,
            "frames_skipped_unchanged": self.frames_skipped_unchanged,
            "frames_dropped": self.frames_dropped,
            "model_calls": self.model_calls,
            "model_calls_cancelled": self.model_calls_cancelled,
            "credits_saved_pct": self.credits_saved_pct,
            "actions_executed": self.actions_executed,
            "stale_ui_aborted": self.stale_ui_aborted,
            "superseded_intent_aborted": self.superseded_intent_aborted,
            "p50_latency_ms": self.percentile(50),
            "p95_latency_ms": self.percentile(95),
            "max_latency_ms": round(max(self.action_latencies_ms), 2) if self.action_latencies_ms else 0.0,
            "avg_barge_in_cancel_ms": (
                round(sum(self.barge_in_cancel_latencies_ms) / len(self.barge_in_cancel_latencies_ms), 2)
                if self.barge_in_cancel_latencies_ms
                else 0.0
            ),
        }


class StreamingModelClient(Protocol):
    """Protocol for a streaming multimodal model that yields commands as they finish."""

    def stream_commands(
        self,
        frame: Frame,
        intent: str,
        intent_rev: int,
        cancel_event: asyncio.Event,
    ) -> AsyncIterator[ActionCommand]: ...


class ConcurrentComputerUseAgent:
    """Decoupled observe -> listen -> infer -> execute runtime."""

    def __init__(
        self,
        model: StreamingModelClient,
        on_execute: Callable[[ActionCommand], None] | None = None,
    ) -> None:
        self.model = model
        self.on_execute = on_execute
        self.slot = LatestFrameSlot()
        self.intent = IntentState()
        self.metrics = AgentMetrics(mode="concurrent")

        self._current_ui_hash: str | None = None
        self._last_frame: Frame | None = None
        self._last_inferred_key: tuple[str, int] | None = None
        self._state_changed = asyncio.Event()
        self._cancel_infer = asyncio.Event()
        self._actions: asyncio.Queue[ActionCommand] = asyncio.Queue()
        self._observe_done = asyncio.Event()
        self._listen_done = asyncio.Event()
        self._stop = asyncio.Event()

    def _record(self, event: str, **data: object) -> None:
        self.metrics.event_log.append(
            {"t_ms": round(time.monotonic() * 1000.0, 2), "event": event, **data}
        )

    async def observe(self, screen_stream: AsyncIterator[Frame]) -> None:
        """Consume high-FPS frames, drop stale ones, and gate unchanged frames."""
        last_seen_hash: str | None = None
        try:
            async for frame in screen_stream:
                self._current_ui_hash = frame.ui_hash
                self._last_frame = frame
                if frame.ui_hash == last_seen_hash:
                    self.slot.frames_seen += 1
                    self.metrics.frames_seen += 1
                    self.metrics.frames_skipped_unchanged += 1
                    continue

                last_seen_hash = frame.ui_hash
                dropped = self.slot.replace(frame)
                self.metrics.frames_seen += 1
                self.metrics.frames_changed += 1
                if dropped:
                    self.metrics.frames_dropped += 1
                    self._record("frame_dropped", frame_id=frame.frame_id, ui_hash=frame.ui_hash)
                self._state_changed.set()
        finally:
            self._observe_done.set()
            self._state_changed.set()

    async def listen(self, audio_stream: AsyncIterator[IntentChunk]) -> None:
        """Consume streaming STT chunks and cancel in-flight inference on barge-in."""
        try:
            async for chunk in audio_stream:
                rev = self.intent.update(chunk)
                if chunk.is_barge_in:
                    self._cancel_infer.set()
                    self._record(
                        "barge_in",
                        intent_rev=rev,
                        text=chunk.text,
                        ts_ms=chunk.timestamp_ms,
                    )
                self._state_changed.set()
        finally:
            self._listen_done.set()
            self._state_changed.set()

    async def infer(self) -> None:
        """Run model inference only on changed (ui_hash, intent_rev) pairs."""
        while not self._stop.is_set():
            await self._state_changed.wait()
            self._state_changed.clear()

            frame = self.slot.take() or self._last_frame
            if frame is None:
                if self._observe_done.is_set() and self._listen_done.is_set():
                    break
                continue

            intent_text = self.intent.text
            intent_rev = self.intent.revision
            state_key = (frame.ui_hash, intent_rev)
            if state_key == self._last_inferred_key:
                if self._observe_done.is_set() and self._listen_done.is_set() and self.slot.peek() is None:
                    break
                continue

            self._cancel_infer.clear()
            self.metrics.model_calls += 1
            self._last_inferred_key = state_key
            started_ms = time.monotonic() * 1000.0
            cancelled = False

            try:
                async for cmd in self.model.stream_commands(
                    frame=frame,
                    intent=intent_text,
                    intent_rev=intent_rev,
                    cancel_event=self._cancel_infer,
                ):
                    if self._cancel_infer.is_set() or self.intent.revision != intent_rev:
                        cancelled = True
                        break
                    await self._actions.put(cmd)
                if not cancelled and (self._cancel_infer.is_set() or self.intent.revision != intent_rev):
                    cancelled = True
            except asyncio.CancelledError:
                cancelled = True
                raise
            finally:
                if cancelled:
                    self.metrics.model_calls_cancelled += 1
                    cancel_ms = round((time.monotonic() * 1000.0) - self.intent.updated_at_ms, 2)
                    if cancel_ms >= 0:
                        self.metrics.barge_in_cancel_latencies_ms.append(cancel_ms)
                    self._record(
                        "infer_cancelled",
                        frame_id=frame.frame_id,
                        intent_rev=intent_rev,
                        elapsed_ms=round(time.monotonic() * 1000.0 - started_ms, 2),
                    )

            if self._observe_done.is_set() and self._listen_done.is_set() and self.slot.peek() is None:
                break

    async def execute(self) -> None:
        """Execute streamed commands only after verifying UI hash and intent revision."""
        while True:
            if self._stop.is_set() and self._actions.empty():
                break
            try:
                cmd = await asyncio.wait_for(self._actions.get(), timeout=0.05)
            except asyncio.TimeoutError:
                if self._stop.is_set():
                    break
                continue

            # Stale UI guard: refuse to click coordinates planned for an old screen.
            if self._current_ui_hash is not None and cmd.source_ui_hash != self._current_ui_hash:
                self.metrics.stale_ui_aborted += 1
                self._record(
                    "stale_ui_aborted",
                    command_id=cmd.command_id,
                    planned_hash=cmd.source_ui_hash,
                    current_hash=self._current_ui_hash,
                )
                continue

            # Intent freshness guard: drop commands superseded by a mid-sentence barge-in.
            if cmd.source_intent_rev != self.intent.revision:
                self.metrics.superseded_intent_aborted += 1
                self._record(
                    "superseded_intent_aborted",
                    command_id=cmd.command_id,
                    planned_rev=cmd.source_intent_rev,
                    current_rev=self.intent.revision,
                )
                continue

            if self.on_execute is not None:
                self.on_execute(cmd)

            latency_ms = round((time.monotonic() * 1000.0) - cmd.planned_at_frame_ms, 2)
            self.metrics.actions_executed += 1
            self.metrics.action_latencies_ms.append(latency_ms)
            self._record(
                "action_executed",
                command_id=cmd.command_id,
                x=cmd.x,
                y=cmd.y,
                latency_ms=latency_ms,
            )

    async def run(
        self,
        screen_stream: AsyncIterator[Frame],
        audio_stream: AsyncIterator[IntentChunk],
    ) -> AgentMetrics:
        """Run all four decoupled loops concurrently until streams drain."""
        obs_task = asyncio.create_task(self.observe(screen_stream))
        lis_task = asyncio.create_task(self.listen(audio_stream))
        inf_task = asyncio.create_task(self.infer())
        exe_task = asyncio.create_task(self.execute())

        await asyncio.gather(obs_task, lis_task, inf_task)
        self._stop.set()
        await exe_task
        return self.metrics


class SequentialComputerUseAgent:
    """Traditional capture -> send -> wait-full-response -> execute baseline."""

    def __init__(
        self,
        model: StreamingModelClient,
        on_execute: Callable[[ActionCommand], None] | None = None,
    ) -> None:
        self.model = model
        self.on_execute = on_execute
        self.metrics = AgentMetrics(mode="sequential")

    async def run(
        self,
        frames: list[Frame],
        initial_intent: str,
        capture_overhead_ms: float = 120.0,
        full_response_wait_ms: float = 420.0,
    ) -> AgentMetrics:
        dummy_cancel = asyncio.Event()
        for frame in frames:
            self.metrics.frames_seen += 1
            self.metrics.frames_changed += 1
            started = time.monotonic() * 1000.0

            # Sequential agents block on capture, full model completion, then execution.
            await asyncio.sleep(capture_overhead_ms / 1000.0)
            self.metrics.model_calls += 1
            buffered: list[ActionCommand] = []
            async for cmd in self.model.stream_commands(frame, initial_intent, 1, dummy_cancel):
                buffered.append(cmd)
            await asyncio.sleep(full_response_wait_ms / 1000.0)

            for cmd in buffered:
                if self.on_execute is not None:
                    self.on_execute(cmd)
                self.metrics.actions_executed += 1
                self.metrics.action_latencies_ms.append(round((time.monotonic() * 1000.0) - started, 2))
        return self.metrics
