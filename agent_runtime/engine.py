"""Decoupled 4-loop asyncio runtime for sub-second computer-use agents.

Integrates four production patterns from leading open-source agent systems:
1. Backpressure (30 FPS vs 2 FPS model): single-slot LatestFrameSlot overwrite
   buffer drops stale frames instead of letting a queue grow unbounded.
2. Hybrid Stale UI Guard (OmniParser / browser-use pattern): every action is
   bound to both a perceptual dHash and a SnapshotRef (element_id@snap-N) so
   execute() fails closed when the UI shifts mid-inference.
3. Mid-sentence Barge-in (Pipecat InterruptionFrame pattern): voice barge-ins
   bump intent revision, cancel in-flight inference, AND flush stale queued
   commands immediately.
4. Credit Efficiency (perceptual dHash Hamming gate): ignores minor pixel
   jitter (blinking cursors, clock ticks) so VLM calls fire only on real UI
   state transitions.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Protocol

from .dhash import SnapshotRef, compute_dhash, dhash_hex, hamming_distance, is_visually_changed


def perceptual_fingerprint(payload: bytes) -> str:
    """Fast exact byte fingerprint used in the naive SHA-256 baseline mode."""
    return hashlib.sha256(payload).hexdigest()[:16]


@dataclass(frozen=True)
class Frame:
    """A single screen observation with both SHA-256 and perceptual 64-bit dHash."""

    frame_id: int
    timestamp_ms: float
    payload: bytes
    ui_hash: str
    dhash: int
    layout_version: int
    target_coords: tuple[int, int]
    target_element: str = "btn_save_entry"
    action_label: str = "click"

    @property
    def snapshot_ref(self) -> SnapshotRef:
        return SnapshotRef(element_id=self.target_element, snapshot_id=self.layout_version)

    @classmethod
    def from_state(
        cls,
        frame_id: int,
        payload: bytes,
        layout_version: int,
        target_coords: tuple[int, int],
        action_label: str = "click",
        grayscale_grid: list[int] | None = None,
        target_element: str = "btn_save_entry",
    ) -> Frame:
        if grayscale_grid is not None:
            dh = compute_dhash(grayscale_grid)
        else:
            # Deterministic fallback dHash when callers supply only raw bytes.
            dh = int(perceptual_fingerprint(payload), 16)
        return cls(
            frame_id=frame_id,
            timestamp_ms=time.monotonic() * 1000.0,
            payload=payload,
            ui_hash=dhash_hex(dh) if grayscale_grid is not None else perceptual_fingerprint(payload),
            dhash=dh,
            layout_version=layout_version,
            target_coords=target_coords,
            target_element=target_element,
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
    """A single streamed command bound to frame dHash, SnapshotRef, and intent rev."""

    command_id: str
    action: str
    x: int
    y: int
    source_frame_id: int
    source_ui_hash: str
    source_dhash: int
    source_snapshot_id: int
    source_ref: str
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
    frames_skipped_jitter: int = 0
    frames_dropped: int = 0
    model_calls: int = 0
    model_calls_cancelled: int = 0
    actions_executed: int = 0
    actions_flushed_on_barge_in: int = 0
    stale_ui_aborted: int = 0
    superseded_intent_aborted: int = 0
    safety_blocked: int = 0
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
            "frames_skipped_jitter": self.frames_skipped_jitter,
            "frames_dropped": self.frames_dropped,
            "model_calls": self.model_calls,
            "model_calls_cancelled": self.model_calls_cancelled,
            "credits_saved_pct": self.credits_saved_pct,
            "actions_executed": self.actions_executed,
            "actions_flushed_on_barge_in": self.actions_flushed_on_barge_in,
            "stale_ui_aborted": self.stale_ui_aborted,
            "superseded_intent_aborted": self.superseded_intent_aborted,
            "safety_blocked": self.safety_blocked,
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
        diff_mode: str = "dhash",
        dhash_threshold: int = 4,
        safety_probe: object | None = None,
        confirmed_high_risk: bool = False,
    ) -> None:
        if diff_mode not in ("dhash", "sha256"):
            raise ValueError(f"Unsupported diff_mode: {diff_mode}")
        self.model = model
        self.on_execute = on_execute
        self.diff_mode = diff_mode
        self.dhash_threshold = dhash_threshold
        self.safety_probe = safety_probe
        self.confirmed_high_risk = confirmed_high_risk
        self.slot = LatestFrameSlot()
        self.intent = IntentState()
        self.metrics = AgentMetrics(mode=f"concurrent_{diff_mode}")

        self._current_ui_hash: str | None = None
        self._current_dhash: int | None = None
        self._current_snapshot_id: int | None = None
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

    def _flush_action_queue(self) -> int:
        """Pipecat-style InterruptionFrame queue flush on barge-in."""
        flushed = 0
        while not self._actions.empty():
            try:
                self._actions.get_nowait()
                flushed += 1
            except asyncio.QueueEmpty:
                break
        if flushed:
            self.metrics.actions_flushed_on_barge_in += flushed
            self._record("queue_flushed", count=flushed)
        return flushed

    async def observe(self, screen_stream: AsyncIterator[Frame]) -> None:
        """Consume high-FPS frames, drop stale ones, and apply diff gating."""
        last_seen_sha: str | None = None
        last_seen_dhash: int | None = None
        try:
            async for frame in screen_stream:
                self._current_ui_hash = frame.ui_hash
                self._current_dhash = frame.dhash
                self._current_snapshot_id = frame.layout_version
                self._last_frame = frame

                if self.diff_mode == "sha256":
                    raw_sha = perceptual_fingerprint(frame.payload)
                    if raw_sha == last_seen_sha:
                        self.slot.frames_seen += 1
                        self.metrics.frames_seen += 1
                        self.metrics.frames_skipped_unchanged += 1
                        continue
                    last_seen_sha = raw_sha
                else:
                    if not is_visually_changed(last_seen_dhash, frame.dhash, self.dhash_threshold):
                        self.slot.frames_seen += 1
                        self.metrics.frames_seen += 1
                        self.metrics.frames_skipped_unchanged += 1
                        if last_seen_dhash is not None and hamming_distance(last_seen_dhash, frame.dhash) > 0:
                            self.metrics.frames_skipped_jitter += 1
                        continue
                    last_seen_dhash = frame.dhash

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
        """Consume streaming STT chunks; barge-in cancels infer and flushes queue."""
        try:
            async for chunk in audio_stream:
                rev = self.intent.update(chunk)
                if chunk.is_barge_in:
                    self._cancel_infer.set()
                    self._flush_action_queue()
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
        """Execute commands only after verifying dHash, SnapshotRef, and intent rev."""
        while True:
            if self._stop.is_set() and self._actions.empty():
                break
            try:
                cmd = await asyncio.wait_for(self._actions.get(), timeout=0.05)
            except asyncio.TimeoutError:
                if self._stop.is_set():
                    break
                continue

            # Hybrid stale UI guard: fail closed if SnapshotRef OR perceptual dHash shifted.
            snapshot_stale = (
                self._current_snapshot_id is not None and cmd.source_snapshot_id != self._current_snapshot_id
            )
            visual_stale = (
                self._current_dhash is not None
                and self.diff_mode == "dhash"
                and is_visually_changed(cmd.source_dhash, self._current_dhash, self.dhash_threshold)
            )
            hash_stale = self._current_ui_hash is not None and cmd.source_ui_hash != self._current_ui_hash
            if snapshot_stale or visual_stale or (self.diff_mode == "sha256" and hash_stale):
                self.metrics.stale_ui_aborted += 1
                self._record(
                    "stale_ui_aborted",
                    command_id=cmd.command_id,
                    source_ref=cmd.source_ref,
                    current_snapshot=self._current_snapshot_id,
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

            # Pre-execution safety probe (SkyDive-style gate for destructive/financial clicks).
            if self.safety_probe is not None:
                decision = self.safety_probe.evaluate(cmd, confirmed_intent=self.confirmed_high_risk)
                if not decision.allowed:
                    self.metrics.safety_blocked += 1
                    self._record(
                        "safety_blocked",
                        command_id=cmd.command_id,
                        reason=decision.reason,
                        source_ref=cmd.source_ref,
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
                ref=cmd.source_ref,
                x=cmd.x,
                y=cmd.y,
                latency_ms=latency_ms,
            )

    async def run(
        self,
        screen_stream: AsyncIterator[Frame],
        audio_stream: AsyncIterator[IntentChunk],
    ) -> AgentMetrics:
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
