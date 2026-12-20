"""FastAPI routes bridging VoiceKhata's backend to the 4-loop concurrent agent runtime."""

from __future__ import annotations

import asyncio
import json
import sys
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agent_runtime import (  # noqa: E402
    ConcurrentComputerUseAgent,
    Frame,
    IntentChunk,
    SafetyProbe,
    synthesize_ui_grid,
)
from agent_runtime.benchmark import TokenStreamingMultimodalModel, run_benchmarks  # noqa: E402
from agent_runtime.live_server import runtime_capabilities  # noqa: E402

router = APIRouter(prefix="/api/agent-runtime", tags=["agent-runtime"])
BENCHMARK_JSON = REPO_ROOT / "agent_runtime" / "docs" / "benchmark_results.json"


class SimulateRequest(BaseModel):
    scenario: Literal["ui_change", "stale_shift", "barge_in", "safety_block"] = "ui_change"


@router.get("/status")
def agent_runtime_status() -> dict[str, object]:
    cached_benchmark = None
    if BENCHMARK_JSON.exists():
        try:
            cached_benchmark = json.loads(BENCHMARK_JSON.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            cached_benchmark = None
    return {
        "ok": True,
        "capabilities": runtime_capabilities(),
        "benchmark": cached_benchmark,
    }


@router.post("/benchmark")
async def agent_runtime_benchmark() -> dict[str, object]:
    return await run_benchmarks()


@router.post("/simulate")
async def agent_runtime_simulate(payload: SimulateRequest) -> dict[str, object]:
    scenario = payload.scenario
    model = TokenStreamingMultimodalModel(first_cmd_ms=110.0, tail_ms=120.0)

    if scenario == "stale_shift":
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0, b"vk:v1", 1, (480, 280), "click_save_entry", synthesize_ui_grid(1), "btn_save_entry"
            )
            await asyncio.sleep(0.05)
            yield Frame.from_state(
                1, b"vk:v2-modal", 2, (540, 390), "click_save_entry", synthesize_ui_grid(2), "btn_save_entry"
            )

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Save 500 udhaar entry", is_final=True)

        agent = ConcurrentComputerUseAgent(model, safety_probe=SafetyProbe())
        metrics = await agent.run(frames(), audio())

    elif scenario == "barge_in":
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0, b"vk:v1", 1, (480, 280), "click_save_entry", synthesize_ui_grid(1), "btn_save_entry"
            )
            await asyncio.sleep(0.24)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Add 500 udhaar for Ramesh", is_final=True, is_barge_in=False)
            await asyncio.sleep(0.04)
            yield IntentChunk("Wait, make that 850 UPI for Suresh", is_final=True, is_barge_in=True)

        agent = ConcurrentComputerUseAgent(model, safety_probe=SafetyProbe())
        metrics = await agent.run(frames(), audio())

    elif scenario == "safety_block":
        async def frames() -> AsyncIterator[Frame]:
            yield Frame.from_state(
                0, b"vk:delete-modal", 1, (510, 340), "delete_ledger_entry", synthesize_ui_grid(1), "btn_delete_entry"
            )

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Delete Ramesh entry", is_final=True)

        agent = ConcurrentComputerUseAgent(model, safety_probe=SafetyProbe(), confirmed_high_risk=False)
        metrics = await agent.run(frames(), audio())

    else:
        async def frames() -> AsyncIterator[Frame]:
            for i in range(15):
                jitter = i if i % 2 == 0 else 0
                yield Frame.from_state(
                    i,
                    f"vk:v1:j={jitter}".encode(),
                    1,
                    (480, 280),
                    "click_save_entry",
                    synthesize_ui_grid(1, jitter_seed=jitter),
                    "btn_save_entry",
                )
                await asyncio.sleep(0.01)

        async def audio() -> AsyncIterator[IntentChunk]:
            yield IntentChunk("Add 500 udhaar for Ramesh", is_final=True)

        agent = ConcurrentComputerUseAgent(model, safety_probe=SafetyProbe())
        metrics = await agent.run(frames(), audio())

    return {
        "scenario": scenario,
        "summary": metrics.summary(),
        "events": metrics.event_log[-10:],
    }
