"""Unit tests for dHash gating, streaming JSON parsing, SnapshotRef, and 4-loop runtime."""

from __future__ import annotations

import asyncio
import time
import unittest
from collections.abc import AsyncIterator

from .dhash import SnapshotRef, compute_dhash, hamming_distance, is_visually_changed, synthesize_ui_grid
from .engine import ActionCommand, ConcurrentComputerUseAgent, Frame, IntentChunk
from .stream_parser import IncrementalActionParser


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
            source_dhash=frame.dhash,
            source_snapshot_id=frame.layout_version,
            source_ref=frame.snapshot_ref.format(),
            source_intent_rev=intent_rev,
            emitted_at_ms=time.monotonic() * 1000.0,
            planned_at_frame_ms=frame.timestamp_ms,
        )


class PrimitiveTests(unittest.TestCase):
    def test_dhash_ignores_minor_cursor_jitter(self) -> None:
        base = compute_dhash(synthesize_ui_grid(layout_version=1, jitter_seed=0))
        jitter = compute_dhash(synthesize_ui_grid(layout_version=1, jitter_seed=3))
        shifted = compute_dhash(synthesize_ui_grid(layout_version=2, jitter_seed=0))

        self.assertLessEqual(hamming_distance(base, jitter), 4)
        self.assertFalse(is_visually_changed(base, jitter, threshold=4))
        self.assertTrue(is_visually_changed(base, shifted, threshold=4))

    def test_snapshot_ref_fails_closed_on_layout_shift(self) -> None:
        ref = SnapshotRef("btn_save_entry", snapshot_id=7)
        self.assertEqual(ref.format(), "btn_save_entry@snap-7")
        self.assertTrue(ref.is_valid_for(7))
        self.assertFalse(ref.is_valid_for(8))

    def test_incremental_action_parser_emits_before_tail_text(self) -> None:
        parser = IncrementalActionParser()
        chunks = [
            "Thinking... {\"act",
            "ion\": \"click\", \"x\": 420",
            ", \"y\": 260, \"ref\": \"btn@snap-1\"}",
            " trailing explanation {\"action\": \"type\", \"text\": \"500\"}",
        ]
        emitted: list[dict[str, object]] = []
        for ch in chunks:
            emitted.extend(parser.feed(ch))

        self.assertEqual(len(emitted), 2)
        self.assertEqual(emitted[0]["action"], "click")
        self.assertEqual(emitted[0]["x"], 420)
        self.assertEqual(emitted[1]["action"], "type")


class ConcurrentAgentTests(unittest.IsolatedAsyncioTestCase):
    async def test_dhash_gate_beats_sha256_under_cursor_jitter(self) -> None:
        async def make_frames() -> AsyncIterator[Frame]:
            for i in range(30):
                jitter = i if i % 2 == 0 else 0
                yield Frame.from_state(
                    i,
                    f"screen-v1-cursor={jitter}".encode(),
                    1,
                    (100, 100),
                    grayscale_grid=synthesize_ui_grid(layout_version=1, jitter_seed=jitter),
                )
                await asyncio.sleep(0.001)

        async def make_audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Open ledger", is_final=True)

        dhash_metrics = await ConcurrentComputerUseAgent(_SlowStreamingModel(20.0), diff_mode="dhash").run(
            make_frames(), make_audio()
        )
        sha_metrics = await ConcurrentComputerUseAgent(_SlowStreamingModel(20.0), diff_mode="sha256").run(
            make_frames(), make_audio()
        )

        self.assertEqual(dhash_metrics.model_calls, 1)
        self.assertGreater(dhash_metrics.frames_skipped_jitter, 0)
        self.assertGreater(sha_metrics.model_calls, dhash_metrics.model_calls)

    async def test_backpressure_drops_stale_frames_instead_of_queuing(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            for i in range(6):
                yield Frame.from_state(
                    i,
                    f"screen-{i}".encode(),
                    i,
                    (100 + i, 200),
                    grayscale_grid=synthesize_ui_grid(layout_version=i),
                )
                await asyncio.sleep(0.01)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Click submit", is_final=True)

        metrics = await ConcurrentComputerUseAgent(_SlowStreamingModel(80.0)).run(frames(), audio())
        self.assertGreater(metrics.frames_dropped, 0)
        self.assertLess(metrics.model_calls, metrics.frames_seen)

    async def test_stale_ui_guard_aborts_click_when_screen_changes_mid_flight(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0, b"button-at-100-100", 1, (100, 100), grayscale_grid=synthesize_ui_grid(1)
            )
            await asyncio.sleep(0.03)
            yield Frame.from_state(
                1, b"layout-shifted-modal", 2, (400, 500), grayscale_grid=synthesize_ui_grid(2)
            )

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Save entry", is_final=True)

        executed: list[ActionCommand] = []
        metrics = await ConcurrentComputerUseAgent(_SlowStreamingModel(70.0), on_execute=executed.append).run(
            frames(), audio()
        )
        self.assertGreaterEqual(metrics.stale_ui_aborted, 1)
        self.assertTrue(all(cmd.source_frame_id == 1 for cmd in executed))

    async def test_barge_in_cancels_in_flight_inference(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0, b"khata-entry-form", 1, (200, 300), grayscale_grid=synthesize_ui_grid(1)
            )
            await asyncio.sleep(0.18)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Add 500 for Ramesh", is_final=True, is_barge_in=False)
            await asyncio.sleep(0.04)
            yield IntentChunk("Cancel, add 800 for Suresh", is_final=True, is_barge_in=True)

        metrics = await ConcurrentComputerUseAgent(_SlowStreamingModel(140.0)).run(frames(), audio())
        self.assertGreaterEqual(metrics.model_calls_cancelled, 1)


if __name__ == "__main__":
    unittest.main()
