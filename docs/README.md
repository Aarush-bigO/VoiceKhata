# 🎙️ VoiceKhata — System Architecture & Specification Guide

> **Authoritative Technical Specification & Presentation Guide**  
> *Scaler × Wispr Flow Hackathon 2026 — Theme: Livelihoods & Small Business*  
>
> 🌐 **[Launch Live Studio App](https://voice-khata-omega.vercel.app/)** | ⚙️ **[Live API Docs](https://voicekhata-api.onrender.com/docs)** | 🎥 **[Watch 3-Min Demo](https://youtu.be/h-x_Elp8baw)**  
> 📥 **[Download Master Pitch & Architecture Deck (8 Slides, 16:9 PDF)](./VoiceKhata-Pitch-Deck.pdf)** | 📡 **[REST, WebSocket & FastMCP API Spec](./API_SPECIFICATION.md)** | 🎬 **[Live Demo Walkthrough](./DEMO-SCRIPT.md)**

---

## 📑 Complete 8-Slide Architecture & Pitch Deck Catalog

Below is the verified registry of all 8 slides in the publication-grade presentation deck, complete with high-resolution `1920×1080` slide previews:

### Slide 01: Executive Cover — VoiceKhata · बोल हिसाब
* **Focus:** Platform overview, zero-key architecture promise (`₹0 / yr`, `<1 sec` voice entry), Obsidian 3D Studio, 5 WebGL characters, and plain-English value proposition for 63M+ Indian shopkeepers.
* **Preview:** [`slide_01.png`](./deck_slides/slide_01.png)
<div align="center"><img src="./deck_slides/slide_01.png" width="90%" alt="VoiceKhata Executive Presentation Cover" /></div>

---

### Slide 02: Problem Statement — 63M+ Indian SMBs
* **Focus:** Five daily bookkeeping leaks at Indian kirana & textile counters (`75%` unlogged daily value, `₹1.8L/yr` forgotten credit, Hindi fractional numerals, `₹34,000/yr` GST tax leakage, and `80%+` bank loan rejection), plus real handwritten paper *bahi-khata* photography.
* **Preview:** [`slide_02.png`](./deck_slides/slide_02.png)
<div align="center"><img src="./deck_slides/slide_02.png" width="90%" alt="Problem Statement and Kirana Market Leaks" /></div>

---

### Slide 03: Proposed Solution & Uniqueness
* **Focus:** Three-step Speak/Snap -> Smart Shop Engine -> Instant Action & Voice Reply workflow, 5 lifelike 3D helpers (`Riya`, `Chetana`, `Kabir`, `Meera`, `Kalpana`), PII privacy guard, duplicate/anomaly Watchdog, and 0–100 PayScore credit scoring.
* **Preview:** [`slide_03.png`](./deck_slides/slide_03.png)
<div align="center"><img src="./deck_slides/slide_03.png" width="90%" alt="Proposed Solution and Differentiation" /></div>

---

### Slide 04: End-to-End System Architecture & 7-Stage Pipeline
* **Focus:** 5-layer architecture (`Next.js 14 :3000 + Three.js TalkingHead GLB`, Compositional Hinglish NLU, `30,433`-record Indic KB, Paperclip 5-Agent Control Plane, and SQLite WAL + `24 kHz` Kokoro-82M Studio Audio) with live counter trace.
* **Preview:** [`slide_04.png`](./deck_slides/slide_04.png)
<div align="center"><img src="./deck_slides/slide_04.png" width="90%" alt="System Architecture and End-to-End Pipeline" /></div>

---

### Slide 05: Voice Tools, AI Models & Cost-Proof Fallback Resilience
* **Focus:** Zero-API lock-in 3-tier neural voice ladder (`Kokoro-82M FP16` -> `Edge Neural HD` -> native OS TTS), deterministic `<12ms` local NLU covering ~98% of store traffic with optional `GROQ_API_KEY` Llama-3.3-70B enhancement, and Docker Compose verification.
* **Preview:** [`slide_05.png`](./deck_slides/slide_05.png)
<div align="center"><img src="./deck_slides/slide_05.png" width="90%" alt="Voice Models and Fallback Resilience" /></div>

---

### Slide 06: 5-Avatar AI Team & Human Neural Voice Roster
* **Focus:** Actual `Three.js` WebGL `.glb` models (`brunette.glb`, `vroid.glb`, `avatarsdk.glb`, `avaturn.glb`, `mpfb.glb`) with distinct voice recipes, Devanagari/English code-switching, and live Obsidian studio preview.
* **Preview:** [`slide_06.png`](./deck_slides/slide_06.png)
<div align="center"><img src="./deck_slides/slide_06.png" width="90%" alt="5-Avatar AI Team and Human Neural Voice Roster" /></div>

---

### Slide 07: Go-To-Market Plan, Growth Loop & Unit Economics
* **Focus:** Three-phase market rollout (`63M+` stores, `18M+` UPI smartphone merchants), zero-ad-spend WhatsApp UPI viral loop, CA partner channel, Free Forever -> ₹149/mo Pro SaaS, and ~1.5% PayScore bank loan origination unit economics.
* **Preview:** [`slide_07.png`](./deck_slides/slide_07.png)
<div align="center"><img src="./deck_slides/slide_07.png" width="90%" alt="Launch Plan and Unit Economics" /></div>

---

### Slide 08: Judge Verification, Live Demo Guide & Thank You
* **Focus:** One-command `docker compose up --build` verification, 30-second live test prompts, `12/12` passing Pytest suites, and MIT public repository summary.
* **Preview:** [`slide_08.png`](./deck_slides/slide_08.png)
<div align="center"><img src="./deck_slides/slide_08.png" width="90%" alt="Thank You and Judge Verification Guide" /></div>

---

## 🧠 Architecture Decision Records (ADRs)

| ID | Title | Decision Summary |
| :--- | :--- | :--- |
| [**ADR-001**](./adr/ADR-001-zero-key-hinglish-nlu-and-sqlite-wal.md) | **Zero-Key Compositional Hinglish NLU & SQLite WAL** | Sub-12ms deterministic multi-clause Hinglish parser + SQLite WAL ACID persistence guaranteeing zero paid secret dependency |
| [**ADR-002**](./adr/ADR-002-three-tier-neural-tts-failover.md) | **3-Tier 24 kHz Neural TTS Failover Ladder** | Local ONNX `Kokoro-82M FP16` -> `Edge Neural HD` -> macOS `say` / browser `SpeechSynthesis` with 64-entry LRU cache |
| [**ADR-003**](./adr/ADR-003-paperclip-control-plane-and-thompson-bandit.md) | **Paperclip 5-Agent Control Plane & Thompson Bandit** | Persistent SQLite agent budgets, human-in-the-loop approvals, Z-score anomaly audit & persistent Beta-Bernoulli reminder bandit |

---

## 🛠️ Additional Technical Guides

- [**API_SPECIFICATION.md**](./API_SPECIFICATION.md) — Complete REST (`/api/*`), WebSocket (`/ws/voice`), and FastMCP JSON-RPC 2.0 (`/api/mcp`) contract reference.
- [**DEMO-SCRIPT.md**](./DEMO-SCRIPT.md) — Step-by-step live demo script covering voice bookkeeping, batch confirmations, 5 avatars, Udhaar UPI links, and Paperclip governance.
