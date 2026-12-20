# VoiceKhata Concurrent Computer-Use Agent Runtime

Decoupled 4-loop `asyncio` architecture (`observe`, `listen`, `infer`, `execute`) built to hit **sub-second action latency** without changing the underlying multimodal model.

![Benchmark Chart](docs/benchmark_chart.svg)

## Architecture

```mermaid
flowchart LR
    S["Screen Stream (30 FPS)"] --> O["observe()\nDiff Gate + Single-Slot Buffer"]
    A["Voice / STT Stream"] --> L["listen()\nIntent Revision + Barge-In Event"]
    O -->|"latest_frame (drops stale)"| I["infer()\nCancellable Streaming Parser"]
    L -->|"intent_rev + cancel_event"| I
    I -->|"ActionCommand (ui_hash, intent_rev)"| E["execute()\nStale UI + Intent Guard"]
```

## Four Problems Solved

1. **Backpressure (30 FPS producer vs 2 FPS model):** `LatestFrameSlot` holds only the single newest changed frame (`replace()` drops unconsumed stale frames instead of letting a queue grow unbounded).
2. **Stale UI guard (layout shifts mid-inference):** Every streamed `ActionCommand` carries the `source_ui_hash` it was planned against. Right before clicking, `execute()` compares `source_ui_hash` with `_current_ui_hash` and aborts if the screen moved.
3. **Mid-sentence barge-in:** Incoming barge-in chunks bump `IntentState.revision` and set `_cancel_infer`, aborting in-flight model streams within milliseconds and guarding `execute()` against superseded commands.
4. **Credit efficiency:** A fast perceptual fingerprint gate skips model calls whenever the UI fingerprint and intent revision are unchanged (over 92% of 30 FPS frames skipped on realistic workloads).

## Benchmark Results (Same Model Latency)

Model timings held constant across both runs (`180 ms` to first streamed command, `220 ms` tail completion) on a 3-second, 30 FPS VoiceKhata ledger stream (`90` frames, `8` UI changes, and `1` mid-sentence barge-in):

| Metric | Sequential Baseline | Concurrent 4-Loop Runtime |
| --- | ---: | ---: |
| p50 Action Latency | `983.01 ms` | **`274.51 ms` (3.58x faster)** |
| p95 Action Latency | `989.45 ms` | **`606.80 ms` (< 1s target)** |
| Model Calls | `8` | **`7` (1 cancelled mid-flight)** |
| Credits Saved vs 30 FPS | `0.0%` | **`92.22%`** (`82 / 90` frames skipped) |
| Stale Frames Dropped | `0` | **`1`** |
| Stale UI Actions Aborted | `0` | **`1`** |
| Avg Barge-In Cancel Latency | N/A | **`15.98 ms`** |

## Key Findings

- **Streaming command execution removes tail wait immediately:** Emitting the first command before the remaining response tokens finish cut median latency by **3.58x** (`983.01 ms` to `274.51 ms`) with zero change to the model.
- **Unchanged-frame gating dominates cost:** On interactive ledger/dashboard workflows, ~91% of 30 FPS frames carry no visual state change; hashing before invoking inference cuts credit burn by **92.22%**.
- **Correctness needs pre-execution verification, not just cancellation:** Even with fast barge-in cancellation (`15.98 ms`), a UI shift between token emission and click execution still requires checking `source_ui_hash` inside `execute()`.

## Quickstart

Zero third-party dependencies required (Python 3.11+ standard library):

```bash
# Run unit tests covering all 4 guarantees
python3 -m unittest -v agent_runtime.test_engine

# Reproduce Sequential vs Concurrent benchmark + regenerate SVG chart
python3 -m agent_runtime.benchmark

# Open interactive visual demo
open agent_runtime/demo.html
```
