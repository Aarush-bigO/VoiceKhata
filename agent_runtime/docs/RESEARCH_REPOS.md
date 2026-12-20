# Global Open-Source Research Index (Verified Dec 21, 2026)

Every repository below was verified live via the GitHub API on Dec 21, 2026.

## 1. Computer-Use & GUI Agent Frameworks

| Repository | Stars | Lang | License | Last Push | Why It Matters |
| --- | ---: | --- | --- | --- | --- |
| https://github.com/browser-use/browser-use | 123,986 | Python | MIT | 2026-12-16 | Top open-source browser agent with DOM/AXTree + vision hybrid automation |
| https://github.com/bytedance/UI-TARS-desktop | 39,602 | TypeScript | Apache-2.0 | 2026-10-09 | Full multimodal desktop agent stack wrapping UI-TARS |
| https://github.com/trycua/cua | 36,540 | Rust | MIT | 2026-12-20 | Computer-Use 2.0 open-source drivers, sandboxes, and background OS actions |
| https://github.com/openai/openai-agents-python | 31,412 | Python | MIT | 2026-12-20 | Official lightweight multi-agent orchestration framework |
| https://github.com/vercel-labs/agent-desktop | 29,339 | Rust | Apache-2.0 | 2026-12-20 | Ultra-fast Rust CLI for desktop computer-use agents |
| https://github.com/microsoft/OmniParser | 25,692 | Notebook | CC-BY-4.0 | 2026-11-25 | Pure-vision UI element & bounding-box parser |
| https://github.com/Skyvern-AI/skyvern | 23,723 | Python | AGPL-3.0 | 2026-12-20 | Vision-first browser workflow automation |
| https://github.com/screenpipe/screenpipe | 22,820 | Rust | Custom | 2026-12-19 | Continuous local screen/audio capture engine (YC S26) |
| https://github.com/anthropics/claude-quickstarts | 22,794 | Python | MIT | 2026-12-17 | Reference computer-use quickstart (sequential loop baseline) |
| https://github.com/simular-ai/Agent-S | 13,260 | Swift | Apache-2.0 | 2026-12-19 | SOTA OS-level GUI agent with hierarchical planning |
| https://github.com/bytedance/UI-TARS | 11,716 | Python | Apache-2.0 | 2026-01-27 | Native GUI VLM predicting pixel coordinates directly |
| https://github.com/bytebot-ai/bytebot | 11,092 | TypeScript | Apache-2.0 | 2025-09-12 | Self-hosted containerized AI desktop agent |
| https://github.com/OthersideAI/self-operating-computer | 10,326 | Python | MIT | 2026-10-19 | Minimal multimodal computer-use framework |
| https://github.com/microsoft/fara | 6,266 | Python | MIT | 2026-09-22 | Fara1.5 frontier computer-use agent models |
| https://github.com/yuruotong1/autoMate | 4,013 | Python | MIT | 2026-12-07 | Local CUA combining OmniParser + screenshot action loop |
| https://github.com/xlang-ai/OSWorld | 3,321 | Python | Apache-2.0 | 2026-12-20 | Standard NeurIPS benchmark for real OS computer-use agents |
| https://github.com/OpenAdaptAI/OpenAdapt | 1,942 | Python | MIT | 2026-12-19 | Regulated-industry CUA harness for demo-to-automation |

## 2. Real-Time Voice, WebRTC & Sub-Second Barge-In

| Repository | Stars | Lang | License | Last Push | Why It Matters |
| --- | ---: | --- | --- | --- | --- |
| https://github.com/pipecat-ai/pipecat | 17,951 | Python | BSD-2-Clause | 2026-12-19 | FrameProcessor pipeline + upstream InterruptionFrame barge-in & queue flush |
| https://github.com/livekit/agents | 15,888 | Python | Apache-2.0 | 2026-12-20 | WebRTC room SFU + real-time voice/video agent runtime (<500ms barge-in) |
| https://github.com/TEN-framework/ten-framework | 11,279 | Python | Custom | 2026-12-19 | Real-time multimodal conversational AI framework |
| https://github.com/snakers4/silero-vad | 10,939 | Python | MIT | 2026-11-26 | Enterprise-grade lightweight Voice Activity Detector (local ONNX) |
| https://github.com/gradio-app/fastrtc | 4,647 | JS/Python | MIT | 2026-10-21 | Turn any Python async function into a live WebRTC audio/video stream |
| https://github.com/nickvasilescu/open-sky | 20 | TypeScript | Custom | 2026-12-19 | Open-source voice-first desktop client inspired by OpenAI SkyDive |

## 3. High-FPS Screen Capture, Frame Diff & Execution

| Repository | Stars | Lang | License | Last Push | Why It Matters |
| --- | ---: | --- | --- | --- | --- |
| https://github.com/microsoft/playwright-python | 15,187 | Python | Apache-2.0 | 2026-12-20 | Fast DOM / AXTree inspection + deterministic browser execution |
| https://github.com/JohannesBuchner/imagehash | 3,901 | Python | BSD-2-Clause | 2026-12-13 | Reference pHash / dHash / aHash perceptual hashing implementation |
| https://github.com/BoboTiG/python-mss | 1,295 | Python | MIT | 2026-12-14 | Pure-Python ctypes 30+ FPS screen capture (macOS / Linux / Windows) |

## 4. Streaming Partial JSON & Structured Agent Outputs

| Repository | Stars | Lang | License | Last Push | Why It Matters |
| --- | ---: | --- | --- | --- | --- |
| https://github.com/BoundaryML/baml | 9,708 | Rust | Apache-2.0 | 2026-12-20 | Schema-aligned streaming parser for structured LLM outputs |
| https://github.com/promplate/partial-json-parser | 141 | Python | MIT | 2026-04-22 | Zero-dependency partial JSON parser for streamed tool calls |
| https://github.com/iw4p/partialjson | 105 | Python | MIT | 2026-12-12 | Repairs incomplete/malformed streamed LLM JSON responses |
| https://github.com/teamchong/vectorjson | 18 | JavaScript | Apache-2.0 | 2026-03-10 | O(n) streaming JSON tool-call parser (act early, abort bad outputs) |

## Best 3 High-Impact Additions for VoiceKhata's `agent_runtime`

1. **`BoboTiG/python-mss`** (MIT): Swap synthetic frames for real 30+ FPS macOS screen capture on a dedicated thread/executor feeding `LatestFrameSlot`.
2. **`snakers4/silero-vad` + `pipecat-ai/pipecat` pattern**: Real local VAD barge-in detection triggering upstream cancellation + action queue flush.
3. **`microsoft/playwright-python`**: Drive the live `VoiceKhata` frontend (`https://voice-khata-omega.vercel.app/`) with real AXTree `SnapshotRef` verification before every click.
