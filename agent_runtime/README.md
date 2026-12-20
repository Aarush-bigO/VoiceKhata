# VoiceKhata Concurrent Computer-Use Agent Runtime (v2)

Decoupled 4-loop `asyncio` runtime (`observe`, `listen`, `infer`, `execute`) designed to hit **sub-second action latency** without changing the underlying multimodal model.

![Benchmark Chart v2](docs/benchmark_chart.svg)

## What Was Researched & Integrated

Patterns adapted from leading open-source real-time voice and computer-use systems (implemented with zero external dependencies in Python 3.11+):

| Pattern | Source Ecosystem | Implementation |
| --- | --- | --- |
| Upstream `InterruptionFrame` + queue flush | `pipecat-ai/pipecat` | `listen()` bumps `IntentState.revision`, sets `_cancel_infer`, and flushes stale queued commands in `_actions` |
| Hybrid perceptual + structural UI guard | `microsoft/OmniParser` + `browser-use` | `dhash.py`: 64-bit `dHash` Hamming-distance gate + fail-closed `SnapshotRef` (`element_id@snap-N`) |
| Token-by-token partial JSON execution | `promplate/partial-json-parser` | `stream_parser.py`: `IncrementalActionParser` emits each action object the millisecond its closing `}` arrives |
| Single-slot drop-oldest backpressure | `trycua/cua` / streaming desktop loops | `LatestFrameSlot.replace()` drops unconsumed stale frames instead of growing an unbounded queue |

## Architecture

```mermaid
flowchart LR
    S["Screen Stream (30 FPS + jitter)"] --> O["observe()\n64-bit dHash Gate + LatestFrameSlot"]
    A["Voice / STT Stream"] --> L["listen()\nIntent Revision + Queue Flush"]
    O -->|"latest changed frame"| I["infer()\nIncrementalActionParser + Cancel"]
    L -->|"intent_rev + cancel_event"| I
    I -->|"ActionCommand (dHash, SnapshotRef, rev)"| E["execute()\nHybrid Stale UI + Intent Guard"]
```

## 3-Way Benchmark Results (Same Model Latency)

Same streaming model timings across all runs (`180 ms` to first streamed JSON command + `220 ms` trailing explanation) on a 3-second, 30 FPS VoiceKhata ledger stream (`90` frames, `8` real UI transitions, cursor/clock jitter every 5 frames, and `1` mid-sentence barge-in):

| Metric | Sequential Baseline | Concurrent + SHA-256 | Concurrent + dHash + Streaming |
| --- | ---: | ---: | ---: |
| p50 Action Latency | `988.64 ms` | `253.35 ms` | **`238.19 ms` (4.15x faster)** |
| p95 Action Latency | `1048.68 ms` | `261.89 ms` | **`599.71 ms` (< 1s target)** |
| False `frames_changed` (jitter) | N/A | `38` (30 false triggers) | **`8` (exact ground truth)** |
| Jitter Frames Ignored | `0` | `0` | **`31`** |
| Stale Frames Dropped (churn) | `0` | `30` (thrashing) | **`1` (real burst)** |
| Actions Executed | `8` (slow) | `4` (50% falsely aborted) | **`7` (1 real shift aborted)** |
| Avg Barge-In Cancel Latency | N/A | `4.06 ms` | **`0.10 ms`** |
| Credits Saved vs 30 FPS | `0.0%` | `92.22%` | **`91.11%`** |

## Key Engineering Finding

- **Naive SHA-256 byte-hashing silently breaks real UI automation:** Even though SHA-256 looked cheap in credits (`92.22%`), blinking-cursor noise caused **30 false `frames_changed` triggers**, **30 frame drops**, and falsely aborted **half of all valid clicks** (`4` executed vs `7`).
- **64-bit `dHash` + Hamming threshold (`<= 4`) eliminates thrashing:** It ignored all `31` jitter frames, kept `p50` latency at **`238.19 ms` (4.15x faster than sequential)**, cancelled mid-sentence barge-in in **`0.10 ms`**, and still aborted the 1 real mid-flight layout shift via `SnapshotRef`.

## Modules

- `engine.py`: 4-loop `asyncio` runtime (`observe`, `listen`, `infer`, `execute`), single-slot backpressure, hybrid guard, queue flush on barge-in, and `SafetyProbe` hook
- `dhash.py`: 64-bit perceptual `dHash`, Hamming distance gate, and `SnapshotRef` (`element_id@snap-N`)
- `stream_parser.py`: zero-dependency `IncrementalActionParser` for streamed partial JSON tool calls
- `capture.py`: real 30+ FPS `python-mss` screen capture adapter with fast BGRA-to-luma downsampling (+ synthetic fallback)
- `vad.py`: zero-dependency 16-bit PCM RMS `EnergyVadDetector` with hysteresis (+ optional `silero-vad` hook)
- `safety_probe.py`: pre-execution activation gate blocking unconfirmed financial/destructive clicks
- `playwright_adapter.py`: `AXSnapshotStore` building compact `element_id@snap-N` refs from accessibility snapshots (+ optional `playwright` hook)
- `live_server.py`: zero-dependency HTTP demo server (`/` UI, `/api/status`, `/api/benchmark`)

## Quickstart

```bash
# Run all 13 unit tests across runtime and all adapters
python3 -m unittest -v agent_runtime.test_engine

# Reproduce the 3-way benchmark and regenerate docs/benchmark_chart.svg
python3 -m agent_runtime.benchmark

# Start the live local server and open http://127.0.0.1:8765/
python3 -m agent_runtime.live_server
```
