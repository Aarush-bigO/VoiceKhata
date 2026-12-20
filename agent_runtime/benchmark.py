"""3-way reproducible benchmark: Sequential vs Concurrent SHA-256 vs Concurrent dHash + Streaming JSON.

Run with:
    python3 -m agent_runtime.benchmark
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import AsyncIterator
from pathlib import Path

from .dhash import synthesize_ui_grid
from .engine import (
    ActionCommand,
    ConcurrentComputerUseAgent,
    Frame,
    IntentChunk,
    SequentialComputerUseAgent,
)
from .stream_parser import IncrementalActionParser

DOCS_DIR = Path(__file__).resolve().parent / "docs"


class TokenStreamingMultimodalModel:
    """Streams real partial JSON tokens and emits commands via IncrementalActionParser."""

    def __init__(self, first_cmd_ms: float = 180.0, tail_ms: float = 220.0) -> None:
        self.first_cmd_ms = first_cmd_ms
        self.tail_ms = tail_ms

    async def _sleep_cancellable(self, total_ms: float, cancel_event: asyncio.Event) -> bool:
        remaining = total_ms / 1000.0
        while remaining > 0:
            if cancel_event.is_set():
                return True
            step = min(0.01, remaining)
            await asyncio.sleep(step)
            remaining -= step
        return cancel_event.is_set()

    async def stream_commands(
        self,
        frame: Frame,
        intent: str,
        intent_rev: int,
        cancel_event: asyncio.Event,
    ) -> AsyncIterator[ActionCommand]:
        ref = frame.snapshot_ref.format()
        first_json = json.dumps(
            {
                "action": frame.action_label,
                "x": frame.target_coords[0],
                "y": frame.target_coords[1],
                "ref": ref,
            }
        )
        # Split JSON into realistic token deltas to exercise incremental parsing.
        chunks = [first_json[i : i + 10] for i in range(0, len(first_json), 10)]
        slice_ms = self.first_cmd_ms / max(1, len(chunks))
        parser = IncrementalActionParser()

        for delta in chunks:
            if await self._sleep_cancellable(slice_ms, cancel_event):
                return
            for obj in parser.feed(delta):
                yield ActionCommand(
                    command_id=f"cmd-{frame.frame_id}-r{intent_rev}",
                    action=str(obj["action"]),
                    x=int(obj["x"]),
                    y=int(obj["y"]),
                    source_frame_id=frame.frame_id,
                    source_ui_hash=frame.ui_hash,
                    source_dhash=frame.dhash,
                    source_snapshot_id=frame.layout_version,
                    source_ref=str(obj.get("ref", ref)),
                    source_intent_rev=intent_rev,
                    emitted_at_ms=time.monotonic() * 1000.0,
                    planned_at_frame_ms=frame.timestamp_ms,
                )

        # Simulated trailing model explanation tokens after the action JSON closed.
        await self._sleep_cancellable(self.tail_ms, cancel_event)


async def _screen_stream_30fps_with_jitter(
    total_frames: int = 90,
    change_indices: set[int] | None = None,
    jitter_every: int = 5,
) -> AsyncIterator[Frame]:
    """Emit 30 FPS VoiceKhata frames with both real UI changes and cursor/clock jitter."""
    changes = change_indices or {0, 12, 24, 25, 26, 48, 60, 75}
    layout_version = 0

    for idx in range(total_frames):
        if idx in changes:
            layout_version += 1
        jitter = idx if (idx % jitter_every == 0) else 0
        payload = f"voicekhata:v{layout_version}:cursor={jitter}".encode()
        grid = synthesize_ui_grid(layout_version=layout_version, jitter_seed=jitter)
        yield Frame.from_state(
            frame_id=idx,
            payload=payload,
            layout_version=layout_version,
            target_coords=(420 + (layout_version * 37) % 300, 210 + (layout_version * 29) % 240),
            action_label="click_save_entry",
            grayscale_grid=grid,
            target_element="btn_save_entry",
        )
        await asyncio.sleep(1.0 / 30.0)


async def _audio_stream_with_barge_in() -> AsyncIterator[IntentChunk]:
    yield IntentChunk(text="Add 500 udhaar for Ramesh", is_final=True, is_barge_in=False)
    await asyncio.sleep(0.85)
    yield IntentChunk(
        text="Wait, make that 850 paid via UPI for Suresh",
        is_final=True,
        is_barge_in=True,
    )
    await asyncio.sleep(1.2)


def _render_svg_chart(
    seq: dict[str, object],
    conc_sha: dict[str, object],
    conc_dhash: dict[str, object],
) -> str:
    seq_p50 = float(seq["p50_latency_ms"])
    seq_p95 = float(seq["p95_latency_ms"])
    dhash_p50 = float(conc_dhash["p50_latency_ms"])
    dhash_p95 = float(conc_dhash["p95_latency_ms"])
    sha_saved = float(conc_sha["credits_saved_pct"])
    dhash_saved = float(conc_dhash["credits_saved_pct"])
    max_val = max(seq_p95, dhash_p95, 1100.0)

    def bar_w(val: float, max_v: float = max_val, width: int = 410) -> int:
        return max(12, int((val / max_v) * width))

    target_x = 230 + int((1000.0 / max_val) * 410)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="760" height="360" viewBox="0 0 760 360">
  <rect width="760" height="360" rx="14" fill="#0F172A"/>
  <text x="32" y="40" fill="#F8FAFC" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="18" font-weight="700">VoiceKhata Concurrent Computer-Use Agent Benchmark (v2)</text>
  <text x="32" y="62" fill="#94A3B8" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="12">Same model (180ms first JSON cmd + 220ms tail) | 30 FPS with cursor jitter | 1 mid-sentence barge-in</text>

  <line x1="{target_x}" y1="84" x2="{target_x}" y2="212" stroke="#22C55E" stroke-width="2" stroke-dasharray="6,4"/>
  <text x="{target_x}" y="78" text-anchor="middle" fill="#22C55E" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11" font-weight="600">1000ms target</text>

  <text x="32" y="108" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Sequential p50</text>
  <rect x="230" y="92" width="{bar_w(seq_p50)}" height="22" rx="6" fill="#EF4444"/>
  <text x="{238 + bar_w(seq_p50)}" y="108" fill="#FCA5A5" font-family="ui-monospace, monospace" font-size="12">{seq_p50:.1f} ms</text>

  <text x="32" y="140" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Sequential p95</text>
  <rect x="230" y="124" width="{bar_w(seq_p95)}" height="22" rx="6" fill="#B91C1C"/>
  <text x="{238 + bar_w(seq_p95)}" y="140" fill="#FCA5A5" font-family="ui-monospace, monospace" font-size="12">{seq_p95:.1f} ms</text>

  <text x="32" y="172" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Concurrent + dHash p50</text>
  <rect x="230" y="156" width="{bar_w(dhash_p50)}" height="22" rx="6" fill="#38BDF8"/>
  <text x="{238 + bar_w(dhash_p50)}" y="172" fill="#BAE6FD" font-family="ui-monospace, monospace" font-size="12">{dhash_p50:.1f} ms</text>

  <text x="32" y="204" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Concurrent + dHash p95</text>
  <rect x="230" y="188" width="{bar_w(dhash_p95)}" height="22" rx="6" fill="#0284C7"/>
  <text x="{238 + bar_w(dhash_p95)}" y="204" fill="#BAE6FD" font-family="ui-monospace, monospace" font-size="12">{dhash_p95:.1f} ms</text>

  <text x="32" y="246" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">SHA-256 credits saved</text>
  <rect x="230" y="230" width="{bar_w(sha_saved, 100.0)}" height="22" rx="6" fill="#F59E0B"/>
  <text x="{238 + bar_w(sha_saved, 100.0)}" y="246" fill="#FDE68A" font-family="ui-monospace, monospace" font-size="12">{sha_saved:.1f}% ({conc_sha["model_calls"]} calls)</text>

  <text x="32" y="278" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">dHash credits saved</text>
  <rect x="230" y="262" width="{bar_w(dhash_saved, 100.0)}" height="22" rx="6" fill="#22C55E"/>
  <text x="{238 + bar_w(dhash_saved, 100.0)}" y="278" fill="#BBF7D0" font-family="ui-monospace, monospace" font-size="12">{dhash_saved:.1f}% ({conc_dhash["model_calls"]} calls)</text>

  <rect x="32" y="304" width="696" height="36" rx="8" fill="#1E293B"/>
  <text x="48" y="327" fill="#E2E8F0" font-family="ui-monospace, monospace" font-size="12">Jitter skipped: {conc_dhash["frames_skipped_jitter"]}  |  Stale UI aborted: {conc_dhash["stale_ui_aborted"]}  |  Dropped frames: {conc_dhash["frames_dropped"]}  |  Barge-in cancel: {conc_dhash["avg_barge_in_cancel_ms"]}ms</text>
</svg>
"""


async def run_benchmarks() -> dict[str, object]:
    model = TokenStreamingMultimodalModel(first_cmd_ms=180.0, tail_ms=220.0)

    seq_frames = [
        Frame.from_state(
            frame_id=i,
            payload=f"voicekhata:v{i}".encode(),
            layout_version=i,
            target_coords=(420 + i * 20, 260),
            grayscale_grid=synthesize_ui_grid(layout_version=i),
        )
        for i in range(8)
    ]
    seq_agent = SequentialComputerUseAgent(model=model)
    seq_metrics = await seq_agent.run(
        seq_frames,
        initial_intent="Add 500 udhaar for Ramesh",
        capture_overhead_ms=120.0,
        full_response_wait_ms=420.0,
    )

    sha_agent = ConcurrentComputerUseAgent(model=model, diff_mode="sha256")
    sha_metrics = await sha_agent.run(
        screen_stream=_screen_stream_30fps_with_jitter(total_frames=90),
        audio_stream=_audio_stream_with_barge_in(),
    )

    dhash_agent = ConcurrentComputerUseAgent(model=model, diff_mode="dhash", dhash_threshold=4)
    dhash_metrics = await dhash_agent.run(
        screen_stream=_screen_stream_30fps_with_jitter(total_frames=90),
        audio_stream=_audio_stream_with_barge_in(),
    )

    seq_summary = seq_metrics.summary()
    sha_summary = sha_metrics.summary()
    dhash_summary = dhash_metrics.summary()
    speedup = (
        round(float(seq_summary["p50_latency_ms"]) / float(dhash_summary["p50_latency_ms"]), 2)
        if float(dhash_summary["p50_latency_ms"]) > 0
        else 0.0
    )

    report = {
        "sequential": seq_summary,
        "concurrent_sha256": sha_summary,
        "concurrent_dhash_streaming": dhash_summary,
        "p50_speedup_x": speedup,
    }

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    (DOCS_DIR / "benchmark_results.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (DOCS_DIR / "benchmark_chart.svg").write_text(
        _render_svg_chart(seq_summary, sha_summary, dhash_summary),
        encoding="utf-8",
    )
    return report


def main() -> None:
    report = asyncio.run(run_benchmarks())
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
