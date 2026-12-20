"""Reproducible Sequential vs Concurrent benchmark + SVG chart generator.

Run with:
    python3 -m agent_runtime.benchmark
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import AsyncIterator
from pathlib import Path

from .engine import (
    ActionCommand,
    ConcurrentComputerUseAgent,
    Frame,
    IntentChunk,
    SequentialComputerUseAgent,
)

DOCS_DIR = Path(__file__).resolve().parent / "docs"


class SimulatedMultimodalModel:
    """Deterministic streaming VLM model mimicking real API timings.

    First command streams out around `first_cmd_ms`; remaining tokens finish
    after `tail_ms`. Checks `cancel_event` in 10ms slices so mid-sentence
    barge-in aborts cleanly and measurably.
    """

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
        if await self._sleep_cancellable(self.first_cmd_ms, cancel_event):
            return
        yield ActionCommand(
            command_id=f"cmd-{frame.frame_id}-r{intent_rev}",
            action=frame.action_label,
            x=frame.target_coords[0],
            y=frame.target_coords[1],
            source_frame_id=frame.frame_id,
            source_ui_hash=frame.ui_hash,
            source_intent_rev=intent_rev,
            emitted_at_ms=time.monotonic() * 1000.0,
            planned_at_frame_ms=frame.timestamp_ms,
        )
        await self._sleep_cancellable(self.tail_ms, cancel_event)


async def _screen_stream_30fps(
    total_frames: int = 90,
    change_indices: set[int] | None = None,
) -> AsyncIterator[Frame]:
    """Emit a 30 FPS screen stream (3 seconds) with realistic UI changes."""
    changes = change_indices or {0, 12, 24, 25, 26, 48, 60, 75}
    layout_version = 0
    current_payload = b"voicekhata:ledger:view:v0"
    current_coords = (640, 320)

    for idx in range(total_frames):
        if idx in changes:
            layout_version += 1
            current_payload = f"voicekhata:ledger:view:v{layout_version}".encode()
            current_coords = (420 + (layout_version * 37) % 300, 210 + (layout_version * 29) % 240)
        yield Frame.from_state(
            frame_id=idx,
            payload=current_payload,
            layout_version=layout_version,
            target_coords=current_coords,
            action_label="click_save_entry",
        )
        await asyncio.sleep(1.0 / 30.0)


async def _audio_stream_with_barge_in() -> AsyncIterator[IntentChunk]:
    """Emit an initial VoiceKhata command followed by a mid-sentence barge-in."""
    yield IntentChunk(text="Add 500 udhaar for Ramesh", is_final=True, is_barge_in=False)
    await asyncio.sleep(0.85)
    yield IntentChunk(
        text="Wait, make that 850 paid via UPI for Suresh",
        is_final=True,
        is_barge_in=True,
    )
    await asyncio.sleep(1.2)


def _render_svg_chart(seq: dict[str, object], conc: dict[str, object]) -> str:
    """Render a clean zero-dependency SVG comparison chart for the README."""
    seq_p50 = float(seq["p50_latency_ms"])
    seq_p95 = float(seq["p95_latency_ms"])
    conc_p50 = float(conc["p50_latency_ms"])
    conc_p95 = float(conc["p95_latency_ms"])
    max_val = max(seq_p95, conc_p95, 1100.0)

    def bar_w(val: float) -> int:
        return max(12, int((val / max_val) * 430))

    target_x = 220 + int((1000.0 / max_val) * 430)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="760" height="310" viewBox="0 0 760 310">
  <rect width="760" height="310" rx="14" fill="#0F172A"/>
  <text x="32" y="42" fill="#F8FAFC" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="18" font-weight="700">VoiceKhata Concurrent Computer-Use Agent Benchmark</text>
  <text x="32" y="64" fill="#94A3B8" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="12">Same model latency (180ms first cmd + 220ms tail) | 30 FPS screen stream (90 frames)</text>

  <line x1="{target_x}" y1="88" x2="{target_x}" y2="232" stroke="#22C55E" stroke-width="2" stroke-dasharray="6,4"/>
  <text x="{target_x}" y="82" text-anchor="middle" fill="#22C55E" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="11" font-weight="600">1000ms target</text>

  <text x="32" y="116" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Sequential p50</text>
  <rect x="220" y="100" width="{bar_w(seq_p50)}" height="24" rx="6" fill="#EF4444"/>
  <text x="{228 + bar_w(seq_p50)}" y="116" fill="#FCA5A5" font-family="ui-monospace, monospace" font-size="12">{seq_p50:.1f} ms</text>

  <text x="32" y="152" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Sequential p95</text>
  <rect x="220" y="136" width="{bar_w(seq_p95)}" height="24" rx="6" fill="#B91C1C"/>
  <text x="{228 + bar_w(seq_p95)}" y="152" fill="#FCA5A5" font-family="ui-monospace, monospace" font-size="12">{seq_p95:.1f} ms</text>

  <text x="32" y="192" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Concurrent p50</text>
  <rect x="220" y="176" width="{bar_w(conc_p50)}" height="24" rx="6" fill="#38BDF8"/>
  <text x="{228 + bar_w(conc_p50)}" y="192" fill="#BAE6FD" font-family="ui-monospace, monospace" font-size="12">{conc_p50:.1f} ms</text>

  <text x="32" y="228" fill="#CBD5E1" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-size="13">Concurrent p95</text>
  <rect x="220" y="212" width="{bar_w(conc_p95)}" height="24" rx="6" fill="#0284C7"/>
  <text x="{228 + bar_w(conc_p95)}" y="228" fill="#BAE6FD" font-family="ui-monospace, monospace" font-size="12">{conc_p95:.1f} ms</text>

  <rect x="32" y="256" width="696" height="36" rx="8" fill="#1E293B"/>
  <text x="48" y="279" fill="#E2E8F0" font-family="ui-monospace, monospace" font-size="12">Credits saved: {conc["credits_saved_pct"]}%  |  Dropped stale frames: {conc["frames_dropped"]}  |  Stale UI clicks blocked: {conc["stale_ui_aborted"]}  |  Cancelled on barge-in: {conc["model_calls_cancelled"]}</text>
</svg>
"""


async def run_benchmarks() -> dict[str, object]:
    model = SimulatedMultimodalModel(first_cmd_ms=180.0, tail_ms=220.0)

    # Sequential baseline runs on 8 changed frames (the worst-case real-world
    # baseline would call on all 90 frames).
    seq_frames = [
        Frame.from_state(
            frame_id=i,
            payload=f"voicekhata:ledger:view:v{i}".encode(),
            layout_version=i,
            target_coords=(420 + i * 20, 260),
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

    conc_agent = ConcurrentComputerUseAgent(model=model)
    conc_metrics = await conc_agent.run(
        screen_stream=_screen_stream_30fps(total_frames=90),
        audio_stream=_audio_stream_with_barge_in(),
    )

    seq_summary = seq_metrics.summary()
    conc_summary = conc_metrics.summary()
    speedup = (
        round(float(seq_summary["p50_latency_ms"]) / float(conc_summary["p50_latency_ms"]), 2)
        if float(conc_summary["p50_latency_ms"]) > 0
        else 0.0
    )

    report = {
        "sequential": seq_summary,
        "concurrent": conc_summary,
        "p50_speedup_x": speedup,
    }

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    (DOCS_DIR / "benchmark_results.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (DOCS_DIR / "benchmark_chart.svg").write_text(_render_svg_chart(seq_summary, conc_summary), encoding="utf-8")
    return report


def main() -> None:
    report = asyncio.run(run_benchmarks())
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
