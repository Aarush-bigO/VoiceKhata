# VoiceKhata (बोल हिसाब) — ≤2m45s YouTube Demo Script

**Pre-Recording Checklist:**
1. Run `docker compose up --build` (or local `uvicorn` `:8000` + `node server.js` `:3000`) with **no `.env` keys**.
2. Open Chrome at `http://localhost:3000` with microphone access granted and desktop audio enabled.
3. Click **Reset Demo** so seeded balances (`Sharma Ji ₹8,000`, `Verma Store ₹4,000`) are clean.

| Shot | Timecode | Action on Screen | Spoken Voiceover / Live Mic |
|---|---|---|---|
| **1** | `0:00–0:15` | Show `http://localhost:3000` opening directly into Hero Voice Studio, Soundbox, Bento Grid & 5-Agent Control Plane. | **VO:** *"63 million Indian shopkeepers run business by voice—yet software forces English typing. Meet VoiceKhata: India's zero-key Voice AI CFO."* |
| **2** | `0:15–0:30` | Brief split-screen showing `docker compose up --build` with zero `.env` keys + `Zero-Key Local Hinglish NLU` header badge. | **VO:** *"Unlike voice apps trapped behind paid API keys, VoiceKhata starts in one command with zero secrets—and upgrades automatically if Groq is added."* |
| **3** | `0:30–0:55` | Click Mic (or hold), speak in Hindi/Hinglish. Watch `AuraVisualizer` animate, entity chips (`HSN 1101`, `₹800`), 6s Undo bar, and Hindi Soundbox TTS reply. | **Live Mic:** *"Sharma ji ko 800 rupay ka atta udhaar diya"* |
| **4** | `0:55–1:20` | Speak a multi-command breath to trigger **Batch Preview Dialog**, click **Save All**, then click **Try Paper Khata Scan**. | **Live Mic:** *"Priya se sawa teen hazaar UPI mila aur paanch sau kiraya diya"* |
| **5** | `1:20–1:40` | Click **Morning Briefing** on `SoundboxWidget` and listen to the live Hindi CFO readout. | **VO:** *"One tap plays your daily CFO briefing—today vs. yesterday delta, top overdue udhaar, and GSTR-3B days left."* |
| **6** | `1:40–2:05` | Scroll to **Agent Control Plane**: show **Muneem Watchdog** + **Udhaar Collector** (`awaiting_approval`) and click **Approve** to launch pre-filled NPCI UPI `wa.me` reminder. | **VO:** *"Our 5-agent Control Plane keeps humans in the loop—nothing is sent to customers without owner approval."* |
| **7** | `2:05–2:30` | Click **GST Autopilot** → click **Bill** on any sale to show printable CGST/SGST GST Invoice modal → click **Forecast & PayScore** to show 30-day festival curve + MUDRA/SVANidhi schemes. | **VO:** *"Every spoken line generates CGST/SGST invoices, Input Tax Credit, festival cash forecasts, and PayScore loan eligibility."* |
| **8** | `2:30–2:40` | Close on Title & `docker compose up --build` card. | **VO:** *"VoiceKhata — zero keys, offline-ready, built for Bharat."* |
