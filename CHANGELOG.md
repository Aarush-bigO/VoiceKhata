# Changelog

All notable changes to **VoiceKhata · बोल हिसाब** are documented in this file.

## [1.0.0] — 2026-11-30 (Scaler × Wispr Flow Hackathon Release)

### Added
- **Obsidian 3D VoiceKhata Studio (`:3000`):** Next.js 14 standalone app with `Three.js` WebGL `TalkingHead` rig, 5 live avatars (`Riya`, `Chetana`, `Kabir`, `Meera`, `Kalpana`), offline PWA sync queue, Bento drawer tabs, Batch Confirmation dialog, 6-second Undo toast, and printable GST invoice modal.
- **3-Tier 24 kHz Neural Voice Synthesis (`:8000`):** Local ONNX `Kokoro-82M FP16` WAV mastering with Hinglish-to-Devanagari phonetic routing, `Edge Neural HD` fallback, `macOS say` / browser `SpeechSynthesis` offline safety net, and 64-entry LRU cache.
- **Compositional Hinglish & Devanagari NLU:** Sub-12ms deterministic multi-clause splitter, Indian fractional numerals (*dedh*, *sawa*, *paune*, *dhai*, *lakh*, *crore*), safe AST math/EMI/GST calculator, and optional `GROQ_API_KEY` Llama-3.3-70B / Whisper enhancement.
- **Sovereign 30,433-Record Indic KB & External Connectors:** In-memory sub-2ms search index for FMCG FEFO SKUs, APMC Mandi rates, NPCI UPI dispute SLAs, cyber defense guides, GST HSN codes, plus cached Razorpay IFSC and live FX lookup.
- **Paperclip 5-Agent Control Plane & Muneem Watchdog:** Persistent SQLite org chart, monthly budget caps, heartbeat execution, owner Approve/Dismiss gates, Z-score anomaly audit, and persistent Beta-Bernoulli Thompson Sampling *Udhaar* reminder bandit.
- **FastMCP JSON-RPC 2.0 Server:** `/api/mcp` + `/.well-known/mcp/server-card.json` + `/.well-known/agent-skills/index.json` exposing 7 live shop & intelligence tools.
- **12/12 Pytest Verification & Publication-Grade Docs:** End-to-end API, WAL concurrency, Thompson bandit, Watchdog, MCP, and 5-avatar TTS test coverage alongside 8-slide architecture & pitch deck (`docs/VoiceKhata-Pitch-Deck.pdf`).
