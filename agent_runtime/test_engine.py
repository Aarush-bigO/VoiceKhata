"""Unit tests for the four core guarantees in ConcurrentComputerUseAgent."""

from __future__ import annotations

import asyncio
import time
import unittest
from collections.abc import AsyncIterator

from .engine import (
    ActionCommand,
    ConcurrentComputerUseAgent,
    Frame,
    IntentChunk,
)


class _SlowStreamingModel:
    def __init__(self, delay_ms: float = 120.0) -> None:
        self.delay_ms = delay_ms
        self.calls = 0

    async def stream_commands(
        self,
        frame: Frame,
        intent: str,
        intent_rev: int,
        cancel_event: asyncio.Event,
    ) -> AsyncIterator[ActionCommand]:
        self.calls += 1
        remaining = self.delay_ms / 1000.0
        while remaining > 0:
            if cancel_event.is_set():
                return
            step = min(0.005, remaining)
            await asyncio.sleep(step)
            remaining -= step
        yield ActionCommand(
            command_id=f"c-{frame.frame_id}-r{intent_rev}",
            action="click",
            x=frame.target_coords[0],
            y=frame.target_coords[1],
            source_frame_id=frame.frame_id,
            source_ui_hash=frame.ui_hash,
            source_intent_rev=intent_rev,
            emitted_at_ms=time.monotonic() * 1000.0,
            planned_at_frame_ms=frame.timestamp_ms,
        )


class ConcurrentAgentTests(unittest.IsolatedAsyncioTestCase):
    async def test_perceptual_diff_gate_skips_unchanged_frames(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            for i in range(30):
                yield Frame.from_state(i, b"same-screen-bytes", 1, (100, 100))
                await asyncio.sleep(0.001)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Open ledger", is_final=True)

        model = _SlowStreamingModel(delay_ms=20.0)
        agent = ConcurrentComputerUseAgent(model)
        metrics = await agent.run(frames(), audio())

        self.assertEqual(metrics.frames_seen, 30)
        self.assertEqual(metrics.frames_skipped_unchanged, 29)
        self.assertEqual(metrics.model_calls, 1)
        self.assertGreater(metrics.credits_saved_pct, 95.0)

    async def test_backpressure_drops_stale_frames_instead_of_queuing(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            for i in range(6):
                yield Frame.from_state(i, f"screen-{i}".encode(), i, (100 + i, 200))
                await asyncio.sleep(0.01)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Click submit", is_final=True)

        model = _SlowStreamingModel(delay_ms=80.0)
        agent = ConcurrentComputerUseAgent(model)
        metrics = await agent.run(frames(), audio())

        self.assertGreater(metrics.frames_dropped, 0)
        self.assertLess(metrics.model_calls, metrics.frames_seen)

    async def test_stale_ui_guard_aborts_click_when_screen_changes_mid_flight(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(0, b"button-at-100-100", 1, (100, 100))
            await asyncio.sleep(0.03)
            # UI shifts while model is still generating coordinates for frame 0.
            yield Frame.from_state(1, b"layout-shifted-modal", 2, (400, 500))

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Save entry", is_final=True)

        executed: list[ActionCommand] = []
        model = _SlowStreamingModel(delay_ms=70.0)
        agent = ConcurrentComputerUseAgent(model, on_execute=executed.append)
        metrics = await agent.run(frames(), audio())

        self.assertGreaterEqual(metrics.stale_ui_aborted, 1)
        self.assertTrue(all(cmd.source_frame_id == 1 for cmd in executed))

    async def test_barge_in_cancels_in_flight_inference(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(0, b"khata-entry-form", 1, (200, 300))
            await asyncio.sleep(0.18)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Add 500 for Ramesh", is_final=True, is_barge_in=False)
            await asyncio.sleep(0.04)
            yield IntentChunk("Cancel, add 800 for Suresh", is_final=True, is_barge_in=True)

        model = _SlowStreamingModel(delay_ms=140.0)
        agent = ConcurrentComputerUseAgent(model)
        metrics = await agent.run(frames(), audio())

        self.assertGreaterEqual(metrics.model_calls_cancelled, 1)


if __name__ == "__main__":
    unittest.main()
