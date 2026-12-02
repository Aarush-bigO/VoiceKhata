# 📡 VoiceKhata — REST, WebSocket & FastMCP API Specification

**Live Web App:** `https://voice-khata-omega.vercel.app/`  
**Live Backend URL:** `https://voicekhata-api.onrender.com` *(OpenAPI docs at `https://voicekhata-api.onrender.com/docs` · Local Docker: `http://localhost:8000`)*  
**Real-Time Socket:** `wss://voicekhata-api.onrender.com/ws/voice` *(Local: `ws://localhost:8000/ws/voice`)*  
**MCP Endpoint:** `POST https://voicekhata-api.onrender.com/api/mcp` *(JSON-RPC 2.0)*

---

## 1. System Health & Telemetry

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Validates SQLite `SELECT 1`, checks optional `GROQ_API_KEY` mode, returns `enterprise_kb_records` (`30,433`) & provider matrix |
| `GET` | `/api/telemetry` | Returns runtime request counters (`voice_calls`, `tts_calls`, `mcp_calls`, `nlu_latency_ms`) |
| `POST` | `/api/demo/reset` | Resets SQLite ledger, customers, Paperclip roster, and seeded demo records cleanly for live judging |

---

## 2. Voice, Audio, Vision & Speech Synthesis

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/process-voice` | Accepts `{ text, language, persona_id }` -> masks PII -> splits multi-clause Hinglish/Devanagari utterances -> runs NLU/Universal Brain -> logs atomic ledger or returns batch preview |
| `POST` | `/api/process-audio` | Multipart audio upload -> Groq Whisper transcription (when `GROQ_API_KEY` is configured) or graceful local guidance -> routes through `execute_voice_command` |
| `POST` | `/api/process-image` | Multipart bill/notebook photo -> extracts line items, party, amount, and GST HSN tags (with zero-key sample bill fallback) |
| `POST` | `/api/tts` | Accepts `{ text, persona_id }` -> 3-tier waterfall (`Kokoro-82M FP16` 24 kHz WAV -> `Edge Neural HD` MP3 -> `macOS say` WAV) backed by 64-entry LRU cache |

### Real-Time WebSocket (`/ws/voice`)

Bi-directional JSON streaming channel for voice commands and live stage synchronization:
```json
// Client -> Server
{ "text": "Sharma ji ko dedh hazaar atta udhaar diya", "language": "hi-IN", "persona_id": "Riya" }

// Server -> Client
{
  "type": "voice_result",
  "reply": "...",
  "persona_id": "Riya",
  "entries": [...],
  "requires_confirmation": false,
  "anomalies": []
}
```

---

## 3. Ledger, Customers, GST & Invoices

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/entries` | List recent `ledger_entries` ordered chronologically |
| `POST` | `/api/entries/batch` | Commit confirmed multi-command voice entries atomically to SQLite WAL & update `Customer` balances |
| `DELETE` | `/api/entries/{entry_id}` | Roll back entry within undo window and recompute customer `total_credit`, `total_paid`, `total_due` |
| `GET` | `/api/customers` | List tracked credit customers with `total_due`, `reminder_count`, and transaction timestamps |
| `POST` | `/api/customers/{customer_id}/settle` | Record cash/UPI settlement against outstanding *Udhaar* & reward Thompson Sampling Bandit arm |
| `POST` | `/api/customers/{customer_id}/remind` | Generate `upi://pay` link & Thompson Bandit 3-tier Hindi WhatsApp escalation draft (awaits approval unless explicitly triggered) |
| `GET` | `/api/dashboard` | Live totals (`today_sales`, `today_expenses`, `total_udhaar`, `pay_score` `0–100`) & KPI breakdown |
| `GET` | `/api/briefing` | Morning shop briefing with festival calendar alerts, overdue credit summary & priority actions |
| `GET` | `/api/gst` | Output CGST/SGST vs. Input Tax Credit (ITC) breakdown & exportable tax summary |
| `GET` | `/api/invoices/{entry_id}` | Printable CGST/SGST tax invoice payload with HSN classification & shop GSTIN |
| `GET` | `/api/forecast` | 30-day working-capital projection anchored on Indian retail & festival seasonality |
| `GET` | `/api/settings` | Read `store_settings` (`shop_name`, `upi_vpa`, `gstin`) |
| `PUT` | `/api/settings` | Persist updated `shop_name`, NPCI `upi_vpa`, and GSTIN live |

---

## 4. Paperclip 5-Agent Control Plane

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/agents` | Fetch Paperclip org roster (`Muneem Voice`, `Udhaar Collector`, `GST Autopilot`, `Cashflow Forecaster`, `Muneem Watchdog`), budget units, average latency, and audit log stream |
| `POST` | `/api/agents/roster/{slug}/toggle` | Pause or resume any specialist agent (`active` <-> `paused`; blocks resume if `units_used >= monthly_budget_units`) |
| `PUT` | `/api/agents/roster/{slug}/budget` | Adjust `monthly_budget_units` cap and optionally reset monthly utilization |
| `POST` | `/api/agents/roster/{slug}/heartbeat` | Trigger on-demand specialist heartbeat execution with strict budget deduction & governance logging |
| `POST` | `/api/agents/{log_id}/approve` | Human-in-the-loop approval for gated actions (high-value *Udhaar* reminder / batch confirmation) |
| `POST` | `/api/agents/{log_id}/reject` | Human-in-the-loop dismissal of flagged agent action |

---

## 5. Sovereign 30,433-Record Enterprise Intelligence & External Tools

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/enterprise/stats` | Category counts across FMCG SKUs, APMC Mandi rates, NPCI UPI dispute codes, cyber defense guides & GST HSN rules |
| `GET` | `/api/enterprise/search` | Sub-2ms in-memory token search across `30,433` sovereign Indic retail records (`?q=...&limit=...`) |
| `GET` | `/api/enterprise/anomalies` | Run statistical Z-score spike, 60-minute duplicate, odd-hour & credit concentration fraud audit |
| `GET` | `/api/enterprise/bandit` | Inspect persistent Beta-Bernoulli Thompson Sampling `(alpha, beta)` posterior weights per reminder strategy |
| `GET` | `/api/enterprise/schemes` | Query Indian SMB/MSME & MUDRA government loan schemes dataset |
| `GET` | `/api/enterprise/hsn` | Search HSN/SAC GST catalog (`5%`, `12%`, `18%`, `28%`) |
| `GET` | `/api/enterprise/ifsc/{ifsc}` | Live Razorpay IFSC branch & UPI/IMPS rail verification (600s cache + offline fallback) |
| `GET` | `/api/enterprise/fx` | Live `USD/SGD/EUR` -> `INR` exchange rates backed by 600s cache & benchmark table |

---

## 6. Model Context Protocol (FastMCP JSON-RPC 2.0)

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/.well-known/mcp/server-card.json` | Advertises `VoiceKhata Enterprise MCP` v2.0.0 (`protocolVersion: 2024-11-05`, 7 tools, `30,433` KB records) |
| `GET` | `/.well-known/agent-skills/index.json` | Machine-readable skill manifest (`indic-voice-ledger`, `thompson-udhaar-collector`, `zscore-fraud-watchdog`, `indic-30k-kb`) |
| `POST` | `/api/mcp` | JSON-RPC 2.0 handler supporting `initialize`, `tools/list`, and `tools/call` across 7 registered tools: `get_khata_summary`, `search_indic_kb`, `audit_ledger_anomalies`, `recommend_udhaar_bandit`, `lookup_gst_hsn`, `verify_ifsc_bank`, `get_mandi_and_fx` |
