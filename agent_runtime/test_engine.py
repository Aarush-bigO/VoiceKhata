"""Unit tests for dHash, streaming JSON parser, capture, VAD, safety probe, AXTree, and 4-loop runtime."""

from __future__ import annotations

import array
import asyncio
import time
import unittest
from collections.abc import AsyncIterator

from .capture import downsample_bgra_to_grid
from .dhash import SnapshotRef, compute_dhash, hamming_distance, is_visually_changed, synthesize_ui_grid
from .engine import ActionCommand, ConcurrentComputerUseAgent, Frame, IntentChunk
from .live_server import runtime_capabilities
from .playwright_adapter import AXSnapshotStore
from .safety_probe import RiskLevel, SafetyProbe
from .stream_parser import IncrementalActionParser
from .vad import EnergyVadDetector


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
            action=frame.action_label,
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
            'Thinking... {"act',
            'ion": "click", "x": 420',
            ', "y": 260, "ref": "btn@snap-1"}',
            ' trailing explanation {"action": "type", "text": "500"}',
        ]
        emitted: list[dict[str, object]] = []
        for ch in chunks:
            emitted.extend(parser.feed(ch))

        self.assertEqual(len(emitted), 2)
        self.assertEqual(emitted[0]["action"], "click")
        self.assertEqual(emitted[0]["x"], 420)
        self.assertEqual(emitted[1]["action"], "type")

    def test_capture_bgra_downsampler_produces_valid_dhash(self) -> None:
        width, height = 18, 16
        # Left half dark, right half bright -> deterministic gradient hash.
        buf = bytearray()
        for _y in range(height):
            for x in range(width):
                val = 20 if x < width // 2 else 220
                buf.extend((val, val, val, 255))
        grid = downsample_bgra_to_grid(bytes(buf), width, height, hash_size=8)
        self.assertEqual(len(grid), 72)
        dh = compute_dhash(grid)
        self.assertGreater(dh, 0)

    def test_energy_vad_triggers_barge_in_only_when_agent_speaking(self) -> None:
        vad = EnergyVadDetector(threshold_rms=500.0, min_speech_frames=2, hangover_frames=3)
        silent = array.array("h", [0] * 160).tobytes()
        loud = array.array("h", [2000] * 160).tobytes()

        ev_silent = vad.process(silent, agent_speaking=True)
        self.assertFalse(ev_silent.barge_in)

        # First loud frame arms hysteresis; second triggers barge-in.
        ev1 = vad.process(loud, agent_speaking=True)
        self.assertFalse(ev1.started_speaking)
        ev2 = vad.process(loud, agent_speaking=True)
        self.assertTrue(ev2.started_speaking)
        self.assertTrue(ev2.barge_in)

    def test_safety_probe_blocks_unconfirmed_financial_action(self) -> None:
        probe = SafetyProbe()
        cmd = ActionCommand(
            command_id="pay-1",
            action="confirm_payment_upi",
            x=300,
            y=400,
            source_frame_id=0,
            source_ui_hash="0" * 16,
            source_dhash=0,
            source_snapshot_id=1,
            source_ref="btn_send_upi@snap-1",
            source_intent_rev=1,
            emitted_at_ms=0.0,
            planned_at_frame_ms=0.0,
        )
        blocked = probe.evaluate(cmd, confirmed_intent=False)
        self.assertFalse(blocked.allowed)
        self.assertEqual(blocked.risk, RiskLevel.HIGH)
        self.assertTrue(blocked.requires_confirmation)

        allowed = probe.evaluate(cmd, confirmed_intent=True)
        self.assertTrue(allowed.allowed)

    def test_ax_snapshot_store_rejects_stale_element_ref(self) -> None:
        store = AXSnapshotStore()
        nodes_v1 = store.ingest([{"id": "save", "role": "button", "name": "Save", "x": 100, "y": 200}])
        ref_v1 = nodes_v1[0].ref.format()
        ok, node, reason = store.verify_ref(ref_v1)
        self.assertTrue(ok)
        self.assertIsNotNone(node)
        self.assertEqual(reason, "ok")

        # Identical snapshot keeps the same snapshot_id.
        store.ingest([{"id": "save", "role": "button", "name": "Save", "x": 100, "y": 200}])
        ok_same, _, _ = store.verify_ref(ref_v1)
        self.assertTrue(ok_same)

        # Layout shift bumps snapshot_id -> old ref fails closed.
        store.ingest([{"id": "save", "role": "button", "name": "Save", "x": 100, "y": 360}])
        ok_stale, stale_node, stale_reason = store.verify_ref(ref_v1)
        self.assertFalse(ok_stale)
        self.assertIsNone(stale_node)
        self.assertTrue(stale_reason.startswith("stale_snapshot:"))

    def test_runtime_capabilities_reports_zero_dep_modules(self) -> None:
        caps = runtime_capabilities()
        self.assertTrue(caps["zero_dep_dhash"])
        self.assertTrue(caps["zero_dep_streaming_parser"])
        self.assertTrue(caps["zero_dep_safety_probe"])
        self.assertTrue(caps["zero_dep_energy_vad"])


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

    async def test_safety_probe_blocks_high_risk_action_in_execute_loop(self) -> None:
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0,
                b"delete-ledger-modal",
                1,
                (300, 300),
                action_label="delete_entry",
                grayscale_grid=synthesize_ui_grid(1),
            )

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Remove duplicate entry", is_final=True)

        executed: list[ActionCommand] = []
        agent = ConcurrentComputerUseAgent(
            _SlowStreamingModel(15.0),
            on_execute=executed.append,
            safety_probe=SafetyProbe(),
            confirmed_high_risk=False,
        )
        metrics = await agent.run(frames(), audio())
        self.assertEqual(metrics.safety_blocked, 1)
        self.assertEqual(len(executed), 0)


if __name__ == "__main__":
    unittest.main()
