# 🎙️ VoiceKhata · बोल हिसाब — Zero-Key Hinglish Voice Business OS & 3D AI Team for Bharat

**VoiceKhata** is an open-source, zero-key voice accounting operating system and 5-avatar 3D WebGL assistant built for India's **63M+ kirana, textile, and MSME shopkeepers**. Speak naturally in Hindi, Hinglish, or English—or snap a handwritten *bahi-khata* page—to log instant GST-tagged bills, recover *Udhaar* via polite Thompson-Sampling WhatsApp UPI links, audit ledger anomalies, build a 0–100 *PayScore* credit profile, and hear responses spoken back in 24 kHz human neural voices with real-time 3D lip-syncing.

> **Built for Scaler × Wispr Flow Hackathon 2026 · Theme: Livelihoods & Small Business**  
> *"Business in India happens out loud. Your account book should listen."*  
>  
> **VoiceKhata = Compositional Hinglish NLU + Obsidian 3D WebGL Studio (5 Avatars) + 3-Tier 24 kHz Neural TTS + 30,433-Record Indic KB + Paperclip 5-Agent Control Plane + FastMCP JSON-RPC 2.0 + SQLite WAL Ledger**

[![Live App](https://img.shields.io/badge/Live_Demo-Vercel_Edge-000000?style=flat&logo=vercel)](https://voice-khata-omega.vercel.app/)
[![Backend API](https://img.shields.io/badge/Backend_API-Render_Cloud-46e3b7?style=flat&logo=render)](https://voicekhata-api.onrender.com/docs)
[![YouTube Demo](https://img.shields.io/badge/Video_Demo-YouTube-ff0000?style=flat&logo=youtube)](https://youtu.be/h-x_Elp8baw)
[![CI Pipeline](https://github.com/Aarush-bigO/VoiceKhata/actions/workflows/ci.yml/badge.svg)](https://github.com/Aarush-bigO/VoiceKhata/actions/workflows/ci.yml)
[![Security Analysis](https://github.com/Aarush-bigO/VoiceKhata/actions/workflows/security.yml/badge.svg)](https://github.com/Aarush-bigO/VoiceKhata/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Backend-FastAPI_%7C_Python_3.11-034f46.svg)](./backend)
[![Next.js 14](https://img.shields.io/badge/Frontend-Next.js_14_%7C_Three.js_WebGL-0041ca.svg)](./frontend)
[![Zero API Keys](https://img.shields.io/badge/Secrets_Required-0_Keys-ffa946.svg)](./.env.example)

---

## 🌐 Live Deployments & Cloud Architecture

> *Note: The FastAPI backend runs on Render's free tier and may take ~50 seconds to wake on the first cold request.*

| Subsystem / Layer | Technology & Provider | Status | Live Production Link |
| :--- | :--- | :---: | :--- |
| **🎭 Obsidian 3D VoiceKhata Studio** *(Main Web App)* | Next.js 14 Standalone + Three.js `TalkingHead` (Vercel Edge) | 🟢 **Live** | **[https://voice-khata-omega.vercel.app](https://voice-khata-omega.vercel.app/)** |
| **🧠 FastAPI NLU, Agents & Neural TTS API** | Python 3.11 + FastAPI + SQLite WAL + Edge Neural HD (Render) | 🟢 **Live** | **[https://voicekhata-api.onrender.com/docs](https://voicekhata-api.onrender.com/docs)** |
| **🔌 FastMCP JSON-RPC Discovery Card** | MCP `2024-11-05` (`7` Live Tools + `30,433` Indic KB) | 🟢 **Live** | **[/.well-known/mcp/server-card.json](https://voicekhata-api.onrender.com/.well-known/mcp/server-card.json)** |
| **🎥 Product Walkthrough Video** | 3-Minute Live Demo (5 Avatars, Mic, WhatsApp UPI & API) | 🟢 **Published** | **[https://youtu.be/h-x_Elp8baw](https://youtu.be/h-x_Elp8baw)** |

### Subsystem Architecture Matrix

| Subsystem / Layer | Technology & Runtime | Port / Protocol | Mode & Cost | Source Link |
| :--- | :--- | :---: | :--- | :--- |
| **🎭 Obsidian 3D Studio** *(5 WebGL Avatars)* | Next.js 14 Standalone + Three.js `TalkingHead` | `:3000` (HTTP / PWA) | 🟢 **Zero-Key Offline-Ready** | [`frontend/`](./frontend) |
| **🎙️ Browser Voice Input** | Chrome/Edge Web Speech API (`hi-IN` & `en-IN`) | In-Browser | 🟢 **$0 Native Browser STT** | [`UnifiedVoiceBar.tsx`](./frontend/src/components/UnifiedVoiceBar.tsx) |
| **🧠 FastAPI Intelligence & NLU Core** | Python 3.11 + FastAPI + Compositional Hinglish NLU | `:8000` (REST / WS) | 🟢 **<12ms Local Execution** | [`backend/voice_processor.py`](./backend/voice_processor.py) |
| **🔊 3-Tier Human Neural TTS Waterfall** | Kokoro-82M FP16 (24 kHz) → Edge Neural HD → OS `say` | `/api/tts` | 🟢 **Zero Paid Voice Keys** | [`backend/kokoro_tts.py`](./backend/kokoro_tts.py) |
| **📚 Sovereign Indic Knowledge Base** | 30,433-Record In-Memory Token Search + Open Connectors | `/api/enterprise/*` | 🟢 **<2ms Local + Cached FX/IFSC** | [`backend/massive_db.py`](./backend/massive_db.py) |
| **🤖 Paperclip 5-Agent Control Plane** | SQLite Budgeted Roster + Z-Score Watchdog + Bandit | `/api/agents/*` | 🟢 **Human-Gated Approval** | [`backend/watchdog.py`](./backend/watchdog.py) |
| **🔌 External Agent Interface** | FastMCP JSON-RPC 2.0 (`7 Registered Tools`) | `/api/mcp` | 🟢 **MCP `2024-11-05` Standard** | [`backend/mcp_router.py`](./backend/mcp_router.py) |
| **💾 ACID Persistent Store** | SQLite 3 WAL Mode (`journal_mode=WAL`) + SQLAlchemy 2.0 | `voicekhata.db` | 🟢 **Concurrent-Safe Local DB** | [`backend/database.py`](./backend/database.py) |

---

## 👤 Builder Details

* **Name:** Aarush Bharti *(Solo Track Builder)*
* **Email:** [aarushbharti2005@gmail.com](mailto:aarushbharti2005@gmail.com)
* **GitHub:** [@Aarush-bigO](https://github.com/Aarush-bigO)
* **Role:** Full-Stack Systems Architect — Compositional Hinglish NLU, 3D WebGL Lip-Sync Studio, 3-Tier Neural TTS Engine, Paperclip Governance & SQLite WAL Ledger

---

## 🎯 Problem Statement

Over **63 million Indian shopkeepers** run their counters out loud every single day—serving 150+ customers simultaneously—yet traditional accounting software forces them to stop, sit down, and type English forms:

1. **Busy Counters Leave No Time to Type:** Stopping mid-checkout to fill multi-field ERP screens causes up to **75%** of daily cash and credit activity to go unlogged.
2. **Forgotten Credit (*Udhaar*) Leaks ₹1.8L/Year:** *Udhaar* scribbled on paper slips and red *bahi-khata* notebooks gets misplaced, disputed, or collected late.
3. **Standard Bots Fail Bharat Numerals:** Generic voice assistants misparse Hinglish phrasing such as *"dedh hazaar"* (`₹1,500`), *"sawa teen hazaar"* (`₹3,250`), *"paune lakh"* (`₹75,000`), and multi-entry utterances in one sentence.
4. **Confusing GST & Lost Tax Savings:** Missing purchase bills and inaccurate HSN rates cost small retailers up to **₹34,000/yr** in avoidable penalties and unclaimed ITC.
5. **No Clean Ledger = Bank Loan Rejection:** Over **80%** of MSME shops lack verifiable digital sales and UPI repayment histories, forcing reliance on costly informal lenders.

```text
Shopkeeper Speaks ("Sharma ji ko sawa hazaar atta udhaar diya") or Snaps Bill
               │
               ▼
      [ PII Privacy Guard ] ──► Redacts Aadhaar / PAN / unapproved contact tokens
               │
               ▼
   [ Compositional Hinglish NLU (<12ms, Zero Keys) ]
   ├── Multi-Clause Utterance Splitter
   ├── Indian Fractional Numerals (dedh, sawa, paune, dhai, lakh, crore)
   ├── HSN / GST Classifier & Safe AST Math / EMI / FX Solver
   └── Optional Groq Llama-3.3-70B Enhancement (if GROQ_API_KEY is set)
               │
               ▼
 [ SQLite WAL Commit + Muneem Watchdog Anomaly Audit ]
   ├── Duplicate 60-Min Window Guard & Statistical Z-Score Spike Check
   └── Batch Confirmation Dialog + 6-Second Undo Safety Toast
               │
               ▼
  [ Paperclip 5-Agent Control Plane & Thompson Bandit ]
   ├── Generates NPCI upi://pay Link & 3-Tier Hindi WhatsApp Draft (Human-Gated)
   └── Updates 0-100 PayScore Creditworthiness Index (MUDRA ₹50K-₹3L Readiness)
               │
               ▼
 [ Obsidian 3D Avatar Reply (24 kHz Neural Audio + Lip-Sync) ]
```

---

## 🏗️ Production System Architecture

```mermaid
flowchart TB
    SHOP["Shopkeeper / Merchant Browser"]
    MCPCLIENT["External AI / IDE MCP Client"]

    subgraph FE["Frontend Obsidian 3D Studio (:3000 - Next.js 14)"]
        UI["Obsidian Hero Stage & Bento Drawer Tabs"]
        AVATAR["Three.js TalkingHead WebGL Engine (5 GLB Avatars)"]
        STT["Web Speech API (hi-IN / en-IN STT)"]
        OFFLINE["localStorage Offline Queue"]
    end

    subgraph BE["Backend Intelligence Core (:8000 - FastAPI)"]
        GW["REST API + WebSocket (/ws/voice) + PII Scrubber"]
        NLU["Compositional Hinglish NLU & Safe AST Solver"]
        TTS["3-Tier Voice Router + 64-Entry LRU Cache"]
        PAPER["Paperclip 5-Agent Governance + Z-Score Watchdog"]
        BANDIT["Thompson Sampling Udhaar Bandit"]
        MCP["FastMCP JSON-RPC 2.0 Server (/api/mcp)"]
    end

    subgraph DATA["Sovereign Storage & Fallback Providers"]
        SQLITE[("SQLite 3 WAL DB + kv_state")]
        KB["30,433-Record In-Memory Indic KB"]
        KOKORO["Kokoro-82M FP16 ONNX (24 kHz WAV)"]
        EDGE["Edge Neural HD Voices / macOS say"]
        EXT["Optional: Groq Llama-3.3-70B / Razorpay IFSC / Open FX"]
    end

    SHOP --> UI
    UI --> STT
    STT --> GW
    UI <-->|Audio + Visemes| AVATAR
    UI -.->|Network Drop| OFFLINE
    OFFLINE -.->|Auto-Sync| GW

    MCPCLIENT <-->|JSON-RPC 2.0| MCP
    GW --> NLU
    NLU --> KB
    NLU -.->|Optional Key| EXT
    NLU --> PAPER
    PAPER --> BANDIT
    PAPER --> SQLITE
    MCP --> SQLITE
    MCP --> KB
    GW --> TTS
    TTS --> KOKORO
    KOKORO -.->|Fallback| EDGE
    TTS --> AVATAR
```

---

## 🗣️ End-to-End Voice-to-Action & Zero-Key NLU Pipeline

Every utterance passes through PII redaction, deterministic multi-clause Indian parsing, statistical Watchdog verification, and human-safety gates before touching the SQLite WAL ledger:

```mermaid
flowchart LR
    IN["Voice / Text / Bill Photo"] --> PII["PII Scrubber (Aadhaar / PAN / Phone)"]
    PII --> SPLIT["Multi-Clause Hinglish Splitter"]
    SPLIT --> NUM["Indian Fractional Numeral Parser"]
    NUM --> ROUTE{"Intent Router"}

    ROUTE -->|"Sale / Udhaar / Expense"| LEDGER["Atomic Ledger Mapper + HSN GST Tag"]
    ROUTE -->|"Balance / Forecast / GST"| QUERY["Dashboard / ITC / 30-Day Predictor"]
    ROUTE -->|"SKUs / Mandi / UPI / Math"| BRAIN["30,433 KB + Safe AST + Live IFSC/FX"]
    ROUTE -->|"Open-Ended & Key Present"| GROQ["Groq Llama-3.3-70B Assist"]

    LEDGER --> WD{"Muneem Watchdog"}
    WD -->|"Multiple Clauses"| BATCH["BatchPreviewDialog Owner Confirm"]
    WD -->|"Single Entry Clean"| WAL[("SQLite WAL Commit")]
    WD -->|"Duplicate or Z-Score Spike"| FLAG["Flag Anomaly + Undo 6s Toast"]

    BATCH -->|Confirmed| WAL
    FLAG --> WAL
    WAL --> SCORE["Recompute Balances + 0-100 PayScore"]
    SCORE --> REPLY["Spoken 3D Avatar Reply"]
```

* **Multi-Clause Batch Splitting:** A single utterance such as *"Sharma ji ko 500 atta udhaar aur Ramesh se 1200 UPI mila"* splits into two typed ledger records previewed in `BatchPreviewDialog.tsx`.
* **Fractional Bharat Math:** Parses *sawa* (`1.25x`), *dedh* (`1.5x`), *dhai* (`2.5x`), *paune* (`N - 0.25`), *hazaar*, *lakh*, *crore*, and Devanagari digits (`१५००`) identically in Python without calling an LLM.

---

## 🔊 3-Tier Human Neural Voice Synthesis & 5-Avatar Lip-Sync

Zero dependency on paid ElevenLabs, OpenAI Audio, or Cartesia APIs. All 5 WebGL characters (`Riya`, `Chetana`, `Kabir`, `Meera`, `Kalpana`) speak distinct Hindi/Hinglish/English neural voices through a deterministic failover waterfall:

```mermaid
sequenceDiagram
    autonumber
    participant UI as Next.js 3D Stage
    participant API as FastAPI /api/tts
    participant NORM as Hinglish Normalizer & LRU Cache
    participant KOK as Tier 1 Kokoro-82M FP16 ONNX
    participant EDGE as Tier 2 Edge Neural HD
    participant OS as Tier 3 macOS say / Web Speech
    participant GLB as Three.js TalkingHead Rig

    UI->>API: POST /api/tts (text, persona_id="Riya")
    API->>NORM: Sanitize currency & convert Hinglish phonetics
    NORM->>NORM: Check 64-entry in-memory LRU cache

    alt Cache HIT
        NORM-->>API: Cached audio bytes
    else Cache MISS
        API->>KOK: Synthesize weighted voice recipe (hf_alpha+af_heart)
        alt Kokoro weights available & success
            KOK->>KOK: RMS loudness normalize to 24 kHz WAV
            KOK-->>API: audio/wav bytes
        else Kokoro unavailable
            API->>EDGE: Stream SwaraNeural / NeerjaNeural / MadhurNeural
            alt Network Neural HD available
                EDGE-->>API: audio/mpeg bytes
            else Completely offline
                API->>OS: Render LEI16 WAV via local OS voice
                OS-->>API: Offline fallback WAV / browser TTS
            end
        end
    end

    API-->>UI: Stream audio + metadata header
    UI->>GLB: Decode audio buffer & drive 25 facial visemes + lip-sync
```

### 5-Avatar AI Team Roster

| Avatar | GLB Mesh (`/public/avatars/`) | Specialty Role | Primary Kokoro-82M Recipe | Fallback Edge Neural HD |
| :--- | :--- | :--- | :--- | :--- |
| **Riya** | `brunette.glb` | Main Shop Accountant *(Hindi / Hinglish)* | `hf_alpha + af_heart` | `hi-IN-SwaraNeural` |
| **Chetana** | `vroid.glb` | Fast Counter Billing *(Indian English)* | `af_bella + af_sky` | `en-IN-NeerjaExpressiveNeural` |
| **Kabir** | `avatarsdk.glb` | Credit & *Udhaar* Coach *(Hindi / Hinglish)* | `hm_omega + am_michael` | `hi-IN-MadhurNeural` |
| **Meera** | `avaturn.glb` | GST & Tax Helper *(Indian English)* | `bf_emma + af_nicole` | `en-IN-NeerjaNeural` |
| **Kalpana** | `mpfb.glb` | Business & Cashflow Planner *(Clear English)* | `af_heart + af_aoede` | `en-US-JennyNeural` |

---

## 🤖 Paperclip 5-Agent Governance & Anomaly Control Plane

VoiceKhata models every autonomous helper (`Muneem Voice`, `Udhaar Collector`, `GST Autopilot`, `Cashflow Forecaster`, `Muneem Watchdog`) as a budgeted specialist employee with explicit owner oversight:

```mermaid
stateDiagram-v2
    [*] --> Active: Default Startup Budget Active
    Active --> Paused: Owner clicks Pause Toggle
    Paused --> Active: Owner clicks Resume
    Active --> BudgetExceeded: units_used >= monthly_budget_units
    BudgetExceeded --> Active: Owner increases budget or resets usage

    Active --> HeartbeatRunning: On-Demand Heartbeat Triggered
    HeartbeatRunning --> Completed: Safe read/forecast executed
    HeartbeatRunning --> AwaitingApproval: Outbound Reminder or Anomaly Detected

    AwaitingApproval --> Completed: Owner clicks Approve
    AwaitingApproval --> Rejected: Owner clicks Dismiss
    Completed --> Active
    Rejected --> Active
```

---

## 💳 Thompson Sampling *Udhaar* Escalation & UPI Pay Loop

Rather than spamming overdue buyers uniformly, VoiceKhata maintains a persistent Beta-Bernoulli multi-armed bandit (`ThompsonSamplingCollector`) per reminder tone/channel/timing combination in SQLite `kv_state`:

```mermaid
sequenceDiagram
    autonumber
    participant HB as Owner / Heartbeat
    participant BANDIT as Thompson Sampling Bandit
    participant WD as Muneem Watchdog
    participant GATE as Human Approval Gate
    participant CUST as Customer WhatsApp + UPI
    participant DB as SQLite WAL

    HB->>BANDIT: Request best reminder arm for overdue Customer
    BANDIT->>BANDIT: Sample Beta(alpha, beta) across Tone x Channel x Timing
    BANDIT-->>WD: Recommend Tier (Friendly / Polite / Firm) & timing
    WD->>WD: Generate NPCI upi://pay?pa=...&am=... link + Hindi text
    WD->>GATE: Log AgentActionLog (status="awaiting_approval")

    alt Owner rejects reminder
        GATE-->>DB: Mark log status="rejected" (zero message sent)
    else Owner approves reminder
        GATE->>CUST: Open 1-tap WhatsApp link + scannable UPI QR
        CUST-->>DB: Settle balance via POST /api/customers/{id}/settle
        DB->>BANDIT: Update winning Beta(alpha, beta) reward weights in kv_state
    end
```

---

## 🔌 FastMCP JSON-RPC 2.0 External Agent Protocol

External MCP-compatible clients can inspect shop health, run anomaly audits, search the `30,433`-record Indic KB, and verify IFSC codes directly over `/api/mcp`:

```mermaid
sequenceDiagram
    autonumber
    participant CLIENT as External AI Agent / IDE
    participant DISC as /.well-known/mcp/server-card.json
    participant MCP as POST /api/mcp (JSON-RPC 2.0)
    participant TOOLS as 7 VoiceKhata Domain Tools
    participant WAL as SQLite WAL & 30k Indic KB

    CLIENT->>DISC: GET server capabilities & protocolVersion
    DISC-->>CLIENT: VoiceKhata Enterprise MCP v2.0.0 (2024-11-05)
    CLIENT->>MCP: initialize + tools/list
    MCP-->>CLIENT: Returns 7 schemas (get_khata_summary ... get_mandi_and_fx)
    CLIENT->>MCP: tools/call ("audit_ledger_anomalies" | "search_indic_kb")
    MCP->>TOOLS: Execute verified internal service call
    TOOLS->>WAL: Query recent entries / 30,433-record token index
    WAL-->>MCP: Structured JSON result
    MCP-->>CLIENT: JSON-RPC 2.0 response payload
```

---

## 🗄️ Database Entity-Relationship Schema (SQLite WAL)

```mermaid
erDiagram
    LEDGER_ENTRIES {
        int id PK
        string customer_name
        string item_description
        float total_amount
        float paid_amount
        float due_amount
        string entry_type "credit, payment, sale, expense, invoice, refund"
        string payment_mode "cash, upi, credit"
        string hsn_code
        float gst_rate
        string raw_voice_text
        string language_detected
        datetime created_at
        boolean is_settled
    }

    CUSTOMERS {
        int id PK
        string name UK
        string phone
        float total_credit
        float total_paid
        float total_due
        int reminder_count
        datetime last_transaction
        datetime created_at
    }

    AGENT_PROFILES {
        int id PK
        string slug UK
        string name UK
        string role
        string reports_to
        string adapter_type
        string status "active, paused, budget_exceeded"
        int monthly_budget_units
        int units_used
        datetime last_heartbeat_at
    }

    AGENT_ACTION_LOGS {
        int id PK
        string agent_name
        string action_title
        string summary
        string status "running, awaiting_approval, completed, rejected"
        float amount_inr
        int latency_ms
        boolean requires_approval
        string target_customer
        datetime created_at
    }

    STORE_SETTINGS {
        int id PK
        string shop_name
        string upi_vpa
        string gstin
        datetime updated_at
    }

    KV_STATE {
        string key PK
        string value_json
        datetime updated_at
    }

    CUSTOMERS ||--o{ LEDGER_ENTRIES : "tracks transactions by name"
    AGENT_PROFILES ||--o{ AGENT_ACTION_LOGS : "records governed executions"
    STORE_SETTINGS ||--o{ LEDGER_ENTRIES : "supplies shop GSTIN and UPI VPA"
    AGENT_PROFILES ||--o{ KV_STATE : "persists Thompson Bandit weights"
```

---

## 📑 System Architecture & Pitch Deck (8 Widescreen Slides)

> **Publication-Grade Pitch & Engineering Deck:** Designed in official Scaler × Wispr Flow typography (`DM Serif Display` + `Plus Jakarta Sans`) pairing non-technical merchant storytelling (Slides 1–3, 6–8) with deep technical systems blueprints (Slides 4–5).  
>  
> 📥 **[Download Master Pitch & Architecture Deck PDF (8 Slides, 7.9 MB)](./docs/VoiceKhata-Pitch-Deck.pdf)** | 📋 **[Browse Docs & ADRs Catalog](./docs/README.md)** | 📡 **[Full API Spec](./docs/API_SPECIFICATION.md)**

<div align="center">
  <a href="./docs/VoiceKhata-Pitch-Deck.pdf">
    <img src="./docs/deck_slides/slide_01.png" alt="VoiceKhata Executive Presentation Cover" width="850" />
  </a>
  <p><em>Click above to open the complete 8-slide PDF presentation.</em></p>
</div>

### Pitch & Architecture Slide Index

| Slide | Title | Focus & Audience | Preview |
| :---: | :--- | :--- | :---: |
| **01** | **VoiceKhata · बोल हिसाब** | Executive pitch, Obsidian 3D UI, 5 WebGL avatars & zero-key value | [`slide_01.png`](./docs/deck_slides/slide_01.png) |
| **02** | **Problem Statement (63M+ SMBs)** | Real paper *bahi-khata* chaos, ₹1.8L/yr credit leakage & GST pain | [`slide_02.png`](./docs/deck_slides/slide_02.png) |
| **03** | **Proposed Solution & Uniqueness** | 3-step voice/photo workflow, PII guard, Watchdog & PayScore loans | [`slide_03.png`](./docs/deck_slides/slide_03.png) |
| **04** | **System Architecture & Pipeline** | 5-layer stack, 7-stage methodology flowchart & live counter trace | [`slide_04.png`](./docs/deck_slides/slide_04.png) |
| **05** | **Voice Models & Fallback Resilience** | Kokoro-82M -> Edge -> OS TTS ladder, NLU/Groq failover & Pytests | [`slide_05.png`](./docs/deck_slides/slide_05.png) |
| **06** | **5-Avatar AI Team & Voice Roster** | `brunette`, `vroid`, `avatarsdk`, `avaturn`, `mpfb` WebGL roster | [`slide_06.png`](./docs/deck_slides/slide_06.png) |
| **07** | **Launch Plan & Unit Economics** | Phased rollout, WhatsApp UPI viral loop, CA partners & ₹149 Pro SaaS | [`slide_07.png`](./docs/deck_slides/slide_07.png) |
| **08** | **Live Judge Verification & Wrap-Up** | 30-second live prompts, `docker compose up --build` & repo badges | [`slide_08.png`](./docs/deck_slides/slide_08.png) |

<details>
<summary><strong>📸 Expand All 8 Slide Previews Inline</strong></summary>

#### Slide 02 — Problem Statement
<img src="./docs/deck_slides/slide_02.png" width="100%" alt="Slide 02 Problem Statement" />

#### Slide 03 — Proposed Solution & Uniqueness
<img src="./docs/deck_slides/slide_03.png" width="100%" alt="Slide 03 Proposed Solution" />

#### Slide 04 — System Architecture & Pipeline
<img src="./docs/deck_slides/slide_04.png" width="100%" alt="Slide 04 System Architecture" />

#### Slide 05 — Voice Tools, AI Models & Fallback Resilience
<img src="./docs/deck_slides/slide_05.png" width="100%" alt="Slide 05 Fallback Resilience" />

#### Slide 06 — 5-Avatar AI Team & Human Voice Roster
<img src="./docs/deck_slides/slide_06.png" width="100%" alt="Slide 06 5-Avatar Roster" />

#### Slide 07 — Go-To-Market Plan & Unit Economics
<img src="./docs/deck_slides/slide_07.png" width="100%" alt="Slide 07 Go-To-Market" />

#### Slide 08 — Thank You & Judge Verification
<img src="./docs/deck_slides/slide_08.png" width="100%" alt="Slide 08 Verification Guide" />

</details>

---

## 📡 REST, WebSocket & FastMCP API Summary

### Core Voice, Ledger & Shop Endpoints
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | SQLite WAL check, zero-key vs Groq mode, `30,433` KB record count & provider status |
| `POST` | `/api/process-voice` | Voice/text Hinglish NLU parsing, PII redaction, GST HSN tagging & ledger execution |
| `POST` | `/api/process-audio` | Audio upload transcription (`Groq Whisper` if configured, local fallback otherwise) |
| `POST` | `/api/process-image` | Handwritten paper bill / *bahi-khata* scan extraction |
| `POST` | `/api/tts` | Character-specific 24 kHz neural audio (`Kokoro-82M -> Edge Neural -> macOS say`) |
| `WS` | `/ws/voice` | Full-duplex WebSocket streaming for voice turns & live ledger updates |
| `GET` / `POST` / `DELETE` | `/api/entries`, `/api/entries/batch`, `/api/entries/{id}` | Ledger history, multi-clause batch commits, and 6-second undo rollback |
| `GET` / `POST` | `/api/customers`, `.../settle`, `.../remind` | *Udhaar* tracker, settlement updates & Thompson Bandit WhatsApp UPI reminders |
| `GET` | `/api/dashboard`, `/api/briefing`, `/api/gst`, `/api/forecast`, `/api/invoices/{id}` | KPI totals, `0–100 PayScore`, ITC GST summary, 30-day cashflow & A4/thermal bills |
| `GET` / `PUT` | `/api/settings` | Configure merchant `shop_name`, NPCI `upi_vpa`, and `gstin` live |

### Paperclip Control Plane, Enterprise KB & MCP Endpoints
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/agents` | Org hierarchy, utilization budgets, average latencies & governance audit log |
| `POST` / `PUT` | `/api/agents/roster/{slug}/toggle`, `.../budget`, `.../heartbeat` | Pause/resume specialist agents, cap monthly units & run heartbeats |
| `POST` | `/api/agents/{log_id}/approve`, `/api/agents/{log_id}/reject` | Owner approval/dismissal gates for sensitive actions |
| `GET` | `/api/enterprise/stats`, `/search`, `/anomalies`, `/bandit`, `/schemes`, `/hsn`, `/ifsc/{ifsc}`, `/fx` | `30,433`-record KB search, Z-score Watchdog audit, Beta bandit posteriors, RAZORPAY IFSC & live FX |
| `POST` | `/api/mcp` (`+ /.well-known/mcp/server-card.json`) | FastMCP JSON-RPC 2.0 server exposing `7` live shop & intelligence tools |

> 📖 Full payload schemas and response formats are documented in [`docs/API_SPECIFICATION.md`](./docs/API_SPECIFICATION.md).

---

## 🔒 Security, Privacy & Fallback Resilience

* **Automatic PII Masking (`normalizer.py`):** Redacts Aadhaar numbers, PAN IDs, and personal identifiers before outbound logs or external queries.
* **Safe AST Math Evaluator (`universal_brain.py`):** Computes GST percentages, shop margins, and EMI formulas using a strict Python `ast` whitelist (never `eval()`).
* **Duplicate & Fraud Watchdog (`watchdog.py`):** Automatically flags identical entries within a 60-minute window, statistical Z-score amount spikes, and odd-hour anomalies.
* **Human-in-the-Loop Financial Gates:** Multi-command batches open `BatchPreviewDialog` first; credit reminders pause at `awaiting_approval` until clicked by the owner.
* **Offline PWA Queue & Zero-Key Failover:** Drops gracefully from `Groq` -> Local NLU, `Kokoro-82M` -> `Edge Neural` -> Native TTS, and Cloud -> `localStorage` offline queue.

---

## 🧪 Engineering Highlights & Verified Pytest Suite

All **13 Pytest verification suites** pass cleanly with **zero secret keys** (`GROQ_API_KEY` unset):

| Test Suite (`backend/tests/test_voicekhata.py`) | Coverage Verified |
| :--- | :--- |
| `test_compositional_indian_numerals` | Hinglish fractional math (*dedh*, *sawa*, *paune*, *dhai*, Devanagari) |
| `test_boundary_safe_nlu_and_intents` | Clause splitting, GST HSN tagging & safe AST boundary guards |
| `test_health_dashboard_and_zero_key_mode` | `/api/health`, `/api/dashboard`, zero-key boot validation |
| `test_voice_entry_duplicate_watchdog_and_undo` | 60-minute duplicate detection, anomaly flags & `/api/entries/{id}` rollback |
| `test_batch_scan_invoice_briefing_and_udhaar_escalation` | Multi-entry batch commit, bill photo scan, CGST/SGST invoice & escalation |
| `test_agent_approve_reject_and_websocket_error_recovery` | Governance Approve/Dismiss flow & WebSocket `/ws/voice` resilience |
| `test_sqlite_wal_concurrent_writes` | Multi-threaded SQLite `WAL` concurrent write safety |
| `test_paperclip_lifecycle_heartbeat_and_budget_cap` | Pause/resume toggle, budget cap enforcement (`409`) & heartbeats |
| `test_enterprise_kb_bandit_anomaly_and_mcp` | `30,433` KB search, Thompson Bandit, Watchdog & FastMCP JSON-RPC 2.0 |
| `test_universal_prompt_coverage_all_domains` | FMCG, Mandi, NPCI UPI, GST, IFSC, FX, EMI & general store prompts |
| `test_tts_all_five_character_voices` | Distinct synthesis paths across `Riya`, `Chetana`, `Kabir`, `Meera`, `Kalpana` |
| `test_every_prompt_across_all_five_avatars` | Full cross-avatar compatibility matrix across real merchant prompts |
| `test_flagship_open_mic_demo_prompts` | Live showcase prompts across English, Hinglish, Google Pay & Devanagari STT |

---

## 💻 Technical Stack Matrix

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend & 3D Studio** | Next.js, React, Tailwind CSS, Three.js | Next `14.2.21`, React `18.3.1`, Three `0.186.1` | Obsidian hero stage, GLB avatar lip-sync, Bento UI, PWA offline sync |
| **Backend API & Realtime** | Python, FastAPI, Uvicorn, WebSockets | FastAPI `>=0.115.6` | Voice NLU routing, REST endpoints, `/ws/voice`, `/api/mcp` JSON-RPC 2.0 |
| **Database Layer** | SQLAlchemy 2.0, SQLite (`WAL`), aiosqlite | SQLAlchemy `>=2.0.36` | Atomic ledger entries, customers, agent budgets & `kv_state` |
| **Neural Audio Waterfall** | Kokoro-ONNX (`kokoro-v1.0.fp16.onnx`), Edge-TTS, NumPy/SoundFile | `kokoro-onnx >=0.4.7`, `edge-tts >=7.0.0` | 24 kHz studio WAV generation, RMS loudness leveling & Edge/OS fallback |
| **Optional Cloud Boost** | Groq API (`llama-3.3-70b-versatile` & Whisper) | Configurable via `.env` | Long-tail conversational polish & server-side audio transcription |

---

## 📁 Repository Directory Structure

```text
VoiceKhata/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Structured Bug & Feature templates
│   ├── workflows/
│   │   ├── ci.yml                  # Automated Pytest (13 suites) + Next.js 14 production build
│   │   └── security.yml            # CodeQL static analysis + dependency vulnerability audit
│   └── pull_request_template.md
├── frontend/
│   ├── public/avatars/             # 5 WebGL .glb 3D characters + FBX gestures
│   ├── src/
│   │   ├── app/                    # Next.js 14 App Router, PWA manifest & Tailwind globals
│   │   ├── components/             # Avatar3DStage, UnifiedVoiceBar, AgentControlPlane, BentoTabs, InvoiceModal
│   │   └── lib/                    # TalkingHead GLB retargeter, dynamicbones, English/Indic visemes & API client
│   ├── Dockerfile
│   └── package.json
├── backend/
│   ├── data/                       # HSN catalog, intent training JSON, MSME schemes, festival & reminder data
│   ├── tts_models/                 # Kokoro-82M FP16 ONNX model & voice style embeddings
│   ├── tests/test_voicekhata.py    # 13 Pytest suites covering NLU, WAL, Paperclip, Bandit, MCP & 5 Avatars
│   ├── database.py                 # SQLite WAL engine & ORM models (LedgerEntry, Customer, AgentProfile, etc.)
│   ├── main.py                     # FastAPI server, REST endpoints, /api/tts & /ws/voice
│   ├── voice_processor.py          # Compositional Hinglish/Devanagari NLU & multi-clause executor
│   ├── universal_brain.py          # Safe AST math/EMI solver + cross-domain router + Groq optional hook
│   ├── intelligence.py             # Statistical anomaly detector, Razorpay IFSC, Open FX & KB connectors
│   ├── massive_db.py               # 30,433-record sovereign Indic Kirana, Mandi & UPI knowledge index
│   ├── thompson_sampler.py         # Persistent Beta-Bernoulli multi-armed bandit for Udhaar reminders
│   ├── watchdog.py                 # 60-minute duplicate guard, morning briefing & 30-day cashflow forecast
│   ├── kokoro_tts.py               # 24 kHz Kokoro-82M FP16 synthesizer & Hinglish-to-Devanagari phonetic router
│   ├── normalizer.py               # PII scrubbing, Indian currency & TTS text sanitizer
│   ├── mcp_router.py               # FastMCP JSON-RPC 2.0 server & .well-known manifests
│   ├── Dockerfile
│   └── requirements.txt
├── docs/
│   ├── adr/                        # Architectural Decision Records (ADR-001 through ADR-003)
│   ├── deck_slides/                # Rendered 1920x1080 slide previews (slide_01.png - slide_08.png)
│   ├── API_SPECIFICATION.md        # Complete REST, WebSocket & FastMCP endpoint documentation
│   ├── DEMO-SCRIPT.md              # Step-by-step live judge walkthrough script
│   ├── README.md                   # Architecture catalog & slide preview index
│   ├── pitch-deck.html             # Print-exact HTML source for the 8-slide deck
│   └── VoiceKhata-Pitch-Deck.pdf   # Publication-grade 8-slide presentation PDF
├── .editorconfig
├── .env.example
├── .gitattributes
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── docker-compose.yml
├── LICENSE
├── render.yaml                     # One-click Render Cloud free Web Service Blueprint
├── SECURITY.md
└── THIRD_PARTY_NOTICES.md
```

---

## 🚀 Quick Start & Local Setup

### Option 1: One-Command Docker Compose *(Zero Secret Keys Required)*

```bash
git clone https://github.com/Aarush-bigO/VoiceKhata.git
cd VoiceKhata
docker compose up --build
```

* **Obsidian 3D Studio UI:** [`http://localhost:3000`](http://localhost:3000)
* **FastAPI Swagger / OpenAPI Docs:** [`http://localhost:8000/docs`](http://localhost:8000/docs)
* **FastMCP Discovery Card:** [`http://localhost:8000/.well-known/mcp/server-card.json`](http://localhost:8000/.well-known/mcp/server-card.json)

### Option 2: Local Development & Verification Tests

**Backend (`:8000`):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest tests/ -v
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend (`:3000`):**
```bash
cd frontend
npm ci
npm run build
npm run dev
```

---

## 🔐 Environment Variables Reference

No `.env` file is required for zero-key startup. Copy [`.env.example`](./.env.example) only if you want optional cloud LLM acceleration or pre-seeded store defaults:

```env
# Optional AI enhancement (leave blank for zero-key local startup)
# GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile

# Store profile defaults (editable live in UI)
MERCHANT_SHOP_NAME=Sunita Kirana & Textiles
MERCHANT_UPI_VPA=voicekhata@upi
MERCHANT_GSTIN=

# Database & CORS
DATABASE_URL=sqlite:///./voicekhata.db
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Frontend endpoints
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

---

## 📄 Open-Source License & Attributions

* Licensed under the **MIT License** — see [`LICENSE`](./LICENSE).
* See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for MIT open-source attributions (`ghostiee-11/munim-ai`, `livekit-examples/agent-starter-react`, `paperclipai/paperclip`, `Aarush-bigO/gnani-vachana-3d`).
