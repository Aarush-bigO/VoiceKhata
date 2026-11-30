# VoiceKhata — बोल हिसाब (Voice-Powered AI Business OS for Bharat)

**Theme:** Livelihoods & Small Business (63M+ Indian Kirana & Retail SMBs)  
**Built for:** Scaler × Wispr Flow — *India Runs on Voice* Hackathon

---

## ✨ Key Capabilities

1. **Zero-Key Instant Startup:** Runs out of the box with **zero `.env` secret keys** using browser Web Speech API (`hi-IN` / `en-IN` STT & TTS), deterministic compositional Hinglish/Devanagari NLU, and SQLite WAL persistence. Automatically upgrades to **Groq Llama-3.3-70b / Whisper / Vision** when `GROQ_API_KEY` is provided.
2. **Compositional Indian Numeral & Multi-Command Batch Voice:** Understands *"dedh hazaar"* (`₹1,500`), *"sawa teen hazaar"* (`₹3,250`), *"paune lakh"* (`₹75,000`), Devanagari (`१५०० रुपये`), and multi-entry utterances (*"Sharma ji ko 500 atta udhaar aur Ramesh se 1200 UPI mila"*) with a **Batch Confirm Dialog** & **6-second Undo toast**.
3. **Snap-a-Khata & Bill Photo-to-Ledger:** Upload a bill/notebook photo (or try the built-in zero-key demo scan) to extract structured transactions + HSN tax tags.
4. **Smart Udhaar + NPCI UPI & 3-Tier WhatsApp Escalation:** Generates real `upi://pay` links and culturally appropriate Hindi WhatsApp reminders (`Tier 1 Friendly` → `Tier 2 Polite Follow-up` → `Tier 3 Firm`).
5. **GST Autopilot & Printable CGST/SGST Invoices:** Auto-maps 20+ Indian kirana/retail goods to HSN codes, calculates Output GST vs. Input Tax Credit (ITC), and generates printable A4/thermal GST bills.
6. **Paperclip 5-Agent Control Plane & Muneem Watchdog:** Persistent org chart (`reports_to`), budget caps, on-demand heartbeats, pause/resume controls, latency telemetry, and Approve/Dismiss governance gates across `Muneem Voice`, `Udhaar Collector`, `GST Autopilot`, `Cashflow Forecaster`, and `Muneem Watchdog`.
7. **Interactive 3D Muneem Avatar Studio (`TalkingHead` WebGL):** Real-time 3D character switcher (`Riya`, `Chetana`, `Kabir`, `Shubham`, `Kalpana`, `Ananya`), 8 cultural gestures (`🙏 Namaste`, `👍`, `👎`, `✋`, `👌`, `☝️`, `🫱`, `🤷`), 25 emoji facial morph expressions, 8 emotional moods, 12 poses/animations (including `Dance` & `Walk`), synced lip-sync on spoken Hindi replies, plus classic 2D Aura Orb toggle.
8. **Interactive Soundbox Morning Briefing & Offline PWA:** One-click Hinglish CFO audio briefing, 30-day Indian festival cash-flow forecast, PayScore credit meter, Aadhaar/PAN PII scrubbing, formula-injection-safe CSV export, and `localStorage` offline queue auto-sync.

---

## 🚀 Quick Start

### Option 1: Docker Compose
```bash
docker compose up --build
```
Open **[http://localhost:3000](http://localhost:3000)** (`http://localhost:8000/docs` for API reference).  
No `.env` file needed! (Optional: copy `.env.example` to `.env` and set `GROQ_API_KEY`.)

### Option 2: Local Development & Tests

**Backend (`:8000`):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest tests/
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend (`:3000`):**
```bash
cd frontend
npm install
npm run dev
```

---

## 📄 License & Attributions
- Licensed under the **MIT License** ([LICENSE](LICENSE)).
- See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for MIT open-source attributions (`ghostiee-11/munim-ai`, `livekit-examples/agent-starter-react`, `paperclipai/paperclip`, `Aarush-bigO/gnani-vachana-3d`).
