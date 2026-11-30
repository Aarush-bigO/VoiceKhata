"""Comprehensive automated test suite for VoiceKhata AI CFO backend."""

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_suite.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")

    # Reload modules so DATABASE_URL points at isolated temp SQLite file
    import importlib
    import database
    import watchdog
    import voice_processor
    import main

    importlib.reload(database)
    importlib.reload(watchdog)
    importlib.reload(voice_processor)
    importlib.reload(main)

    with TestClient(main.app) as c:
        yield c


def test_compositional_indian_numerals():
    from voice_processor import parse_indian_amount

    assert parse_indian_amount("dedh hazaar rupay") == 1500.0
    assert parse_indian_amount("sawa teen hazaar") == 3250.0
    assert parse_indian_amount("paune lakh") == 75000.0
    assert parse_indian_amount("2.5 lakh") == 250000.0
    assert parse_indian_amount("5k rent") == 5000.0
    assert parse_indian_amount("15 hazaar stock") == 15000.0
    assert parse_indian_amount("१५०० रुपये") == 1500.0
    assert parse_indian_amount("पांच हजार किराया") == 5000.0


def test_boundary_safe_nlu_and_intents():
    from voice_processor import fallback_parse, split_voice_clauses

    # "hotel" must NOT trigger "tel" (HSN 1507)
    r_hotel = fallback_parse("Hotel ka bill 500 bhara")
    assert r_hotel["type"] == "expense"
    assert r_hotel["hsn_code"] != "1507"

    # Prompt delimiter & PII guardrails
    from voice_processor import sanitize_voice_input

    scrubbed = sanitize_voice_input("Sharma <|system|> Aadhaar 1234 5678 9012 PAN ABCDE1234F")
    assert "<|" not in scrubbed and "1234 5678 9012" not in scrubbed and "ABCDE1234F" not in scrubbed
    assert "[AADHAAR REDACTED]" in scrubbed and "[PAN REDACTED]" in scrubbed

    # "bill banao" -> invoice, not expense
    r_inv = fallback_parse("Sharma ji ko 1500 saree ka bill banao")
    assert r_inv["type"] == "invoice"
    assert r_inv["customer_name"] == "Sharma Ji"
    assert r_inv["hsn_code"] == "5407"

    # Sale return -> refund, not payment
    r_ref = fallback_parse("Verma Store ne 400 saman wapas kiya")
    assert r_ref["type"] == "refund"

    # Customer balance query
    r_q = fallback_parse("Sharma ji ka udhaar kitna hai")
    assert r_q["type"] == "query"
    assert r_q["customer_name"] == "Sharma Ji"

    # Multi-clause batch split
    clauses = split_voice_clauses("Sharma ji ko 800 atta udhaar aur Ramesh se 1200 UPI mila")
    assert len(clauses) == 2


def test_health_dashboard_and_zero_key_mode(client):
    h = client.get("/api/health").json()
    assert h["status"] == "healthy"
    assert h["groq_configured"] is False

    d = client.get("/api/dashboard").json()
    assert d["total_outstanding"] == 12000.0
    assert len(d["top_debtors"]) == 2
    assert 45 <= d["payscore"]["score"] <= 96


def test_voice_entry_duplicate_watchdog_and_undo(client):
    payload = {"text": "Raju Bhai ko 900 rupay ka chawal udhaar diya", "language": "hi-IN"}
    r1 = client.post("/api/process-voice", json=payload)
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["type"] == "entry"
    assert d1["entry"]["hsn_code"] == "1006"
    assert d1["warnings"] == []

    # Speaking identical entry within 60 mins triggers Muneem Watchdog
    r2 = client.post("/api/process-voice", json=payload)
    assert r2.status_code == 200
    d2 = r2.json()
    assert len(d2["warnings"]) == 1
    assert d2["warnings"][0]["kind"] == "duplicate"

    # Delete duplicate recomputes customer total cleanly
    del_res = client.delete(f"/api/entries/{d2['entry']['id']}")
    assert del_res.status_code == 200
    raju = [c for c in client.get("/api/customers").json() if c["name"] == "Raju Bhai"][0]
    assert raju["total_due"] == 900.0


def test_batch_scan_invoice_briefing_and_udhaar_escalation(client):
    # Multi-command voice returns batch_preview
    batch_resp = client.post(
        "/api/process-voice",
        json={"text": "Suresh ko 500 atta udhaar aur Priya se 1500 UPI mila", "language": "hi-IN"},
    ).json()
    assert batch_resp["type"] == "batch_preview"
    assert len(batch_resp["actions"]) == 2

    save_res = client.post("/api/entries/batch", json=batch_resp["actions"]).json()
    assert save_res["saved"] == 2

    # Snap-a-Khata demo scan
    scan = client.post("/api/process-image", data={"sample_mode": "khata"}).json()
    assert len(scan["actions"]) == 3

    # GST Invoice for a sale entry
    entries = client.get("/api/entries").json()
    sale_entry = next(e for e in entries if e["entry_type"] == "sale")
    inv = client.get(f"/api/invoices/{sale_entry['id']}").json()
    assert inv["invoice_number"].startswith("VK-")
    assert inv["upi_uri"].startswith("upi://pay?")

    # Morning briefing & forecast
    brief = client.get("/api/briefing").json()
    assert "GSTR-3B" in brief["briefing_text"]
    fc = client.get("/api/forecast").json()
    assert len(fc["days"]) == 30

    # 3-Tier WhatsApp remind + Settle
    sharma = next(c for c in client.get("/api/customers").json() if c["name"] == "Sharma Ji")
    rem = client.post(f"/api/customers/{sharma['id']}/remind").json()
    assert rem["whatsapp_url"].startswith("https://wa.me/")
    assert rem["upi_uri"].startswith("upi://pay?")

    stl = client.post(f"/api/customers/{sharma['id']}/settle").json()
    assert stl["settled"] is True


def test_agent_approve_reject_and_websocket_error_recovery(client):
    logs = client.get("/api/agents").json()["logs"]
    pending = next(l for l in logs if l["status"] == "awaiting_approval")

    ap1 = client.post(f"/api/agents/{pending['id']}/approve").json()
    assert ap1["approved"] is True
    # Idempotent second call
    ap2 = client.post(f"/api/agents/{pending['id']}/approve").json()
    assert ap2.get("already_processed") is True

    # Malformed WS frame must return error WITHOUT disconnecting client
    with client.websocket_connect("/ws/voice") as ws:
        ws.send_text("{not valid json")
        err = ws.receive_json()
        assert err["type"] == "error"

        ws.send_json({"type": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"


def test_sqlite_wal_concurrent_writes(client):
    from concurrent.futures import ThreadPoolExecutor

    def post_one(idx: int):
        res = client.post(
            "/api/process-voice",
            json={"text": f"Merchant{idx} ko {100 + idx} rupay udhaar diya", "language": "hi-IN"},
        )
        assert res.status_code == 200
        return res.json()["type"]

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(post_one, range(16)))

    assert all(o == "entry" for o in outcomes)
    dash = client.get("/api/dashboard").json()
    assert dash["total_customers"] >= 16


def test_paperclip_lifecycle_heartbeat_and_budget_cap(client):
    agents_res = client.get("/api/agents").json()
    assert agents_res["company_goal"]
    roster = {a["slug"]: a for a in agents_res["roster"]}
    assert set(roster.keys()) == {
        "muneem-voice",
        "udhaar-collector",
        "gst-autopilot",
        "cashflow-forecaster",
        "muneem-watchdog",
    }
    assert roster["udhaar-collector"]["reports_to"] == "Muneem Voice"

    # Manual heartbeat increments units_used & writes audit log
    before_units = roster["gst-autopilot"]["units_used"]
    hb = client.post("/api/agents/roster/gst-autopilot/heartbeat")
    assert hb.status_code == 200
    assert hb.json()["agent"]["units_used"] == before_units + 1

    # Pause Udhaar Collector -> blocks heartbeat & auto-queue drafts
    paused = client.post("/api/agents/roster/udhaar-collector/toggle", json={"status": "paused"})
    assert paused.status_code == 200
    assert paused.json()["agent"]["status"] == "paused"

    blocked_hb = client.post("/api/agents/roster/udhaar-collector/heartbeat")
    assert blocked_hb.status_code == 409

    # Credit voice entry while Udhaar Collector is paused must log governance skip instead of awaiting_approval
    voice_res = client.post(
        "/api/process-voice",
        json={"text": "Mohan ji ko 900 rupay chawal udhaar diya", "language": "hi-IN"},
    )
    assert voice_res.status_code == 200
    u_logs = client.get("/api/agents", params={"agent_name": "Udhaar Collector"}).json()["logs"]
    assert any("paused" in l["action_title"].lower() for l in u_logs)

    # Resume + test budget hard-stop + budget reset
    resumed = client.post("/api/agents/roster/udhaar-collector/toggle", json={"status": "active"})
    assert resumed.status_code == 200
    assert resumed.json()["agent"]["status"] == "active"

    capped = client.put(
        "/api/agents/roster/udhaar-collector/budget",
        json={"monthly_budget_units": 10, "reset_usage": True},
    )
    assert capped.status_code == 200
    for _ in range(10):
        r = client.post("/api/agents/roster/udhaar-collector/heartbeat")
        assert r.status_code == 200
    over = client.post("/api/agents/roster/udhaar-collector/heartbeat")
    assert over.status_code == 409

    reset_ok = client.put(
        "/api/agents/roster/udhaar-collector/budget",
        json={"monthly_budget_units": 120, "reset_usage": True},
    )
    assert reset_ok.status_code == 200
    assert reset_ok.json()["agent"]["status"] == "active"


def test_enterprise_kb_bandit_anomaly_and_mcp(client):
    stats = client.get("/api/enterprise/stats")
    assert stats.status_code == 200
    sdata = stats.json()
    assert sdata["kb_stats"]["total_records"] >= 30000
    assert len(sdata["mandi_rates"]) >= 1

    search = client.get("/api/enterprise/search", params={"q": "atta", "limit": 8})
    assert search.status_code == 200
    assert len(search.json()["results"]) >= 1

    hsn = client.get("/api/enterprise/hsn", params={"q": "saree"})
    assert hsn.status_code == 200
    assert len(hsn.json()["matches"]) >= 1

    anomalies = client.get("/api/enterprise/anomalies")
    assert anomalies.status_code == 200
    assert "alerts" in anomalies.json()

    bandit = client.get("/api/enterprise/bandit")
    assert bandit.status_code == 200
    assert "debtors" in bandit.json()

    voice_kb = client.post("/api/process-voice", json={"text": "HSN for saree rate?", "language": "hi-IN"})
    assert voice_kb.status_code == 200
    assert "GST" in voice_kb.json()["response"]

    telem = client.get("/api/telemetry")
    assert telem.status_code == 200
    assert telem.json()["knowledge_base"]["total_records"] >= 30000

    card = client.get("/.well-known/mcp/server-card.json")
    assert card.status_code == 200
    assert card.json()["tools_count"] == 7

    mcp_init = client.post("/api/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "initialize"})
    assert mcp_init.status_code == 200
    assert mcp_init.json()["result"]["serverInfo"]["name"] == "VoiceKhata Enterprise MCP"

    mcp_call = client.post(
        "/api/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/call",
            "params": {"name": "search_indic_kb", "arguments": {"query": "mandi"}},
        },
    )
    assert mcp_call.status_code == 200
    assert "results" in mcp_call.json()["result"]["content"][0]["text"]


def test_universal_prompt_coverage_all_domains(client):
    # Enormous seeded multi-day ledger & customers without distorting today's baseline
    assert len(client.get("/api/entries").json()) >= 30
    customers = client.get("/api/customers").json()
    assert len(customers) >= 12
    overdue = [c for c in customers if c["total_due"] > 0]
    assert overdue and overdue[0]["bandit"]["channel"] in ("whatsapp_text", "whatsapp_voice", "sms")

    # 1. Pure English transactions across Ledger types
    sale = client.post(
        "/api/process-voice",
        json={"text": "Sold 4200 Basmati Rice to Patel Kirana via GPay", "language": "en-IN"},
    ).json()
    assert sale["type"] == "entry"
    assert sale["entry"]["customer_name"] == "Patel Kirana"
    assert sale["entry"]["entry_type"] == "sale"
    assert sale["entry"]["payment_mode"] == "upi"

    exp = client.post(
        "/api/process-voice",
        json={"text": "Paid electricity bill 2400 by PhonePe", "language": "en-IN"},
    ).json()
    assert exp["type"] == "entry"
    assert exp["entry"]["entry_type"] == "expense"
    assert exp["entry"]["total_amount"] == 2400.0

    # 2. All-domain intelligent prompt verification
    prompts_and_checks = [
        ("Today sales and profit?", ("8,750", "12,950", "Munafa")),
        ("How much UPI vs Cash today?", ("UPI", "Cash")),
        ("Who owes me money?", ("Sharma Ji", "Verma Store")),
        ("Verma store balance?", ("Verma Store", "4,000")),
        ("How much GST do I owe?", ("Output", "ITC", "GSTR-3B")),
        ("What is my PayScore?", ("PayScore", "/100")),
        ("Which government schemes can I apply for?", ("MUDRA",)),
        ("30 day cashflow forecast?", ("30-Day",)),
        ("Any fraud or anomaly alerts?", ("Watchdog",)),
        ("AI agent team status and approvals?", ("AI Team", "active")),
        ("Best collection strategy for overdue udhaar?", ("Thompson Bandit", "whatsapp")),
        ("UPI error U30 meaning?", ("U30", "SLA")),
        ("Wheat rate in mandi?", ("Wheat", "Quintal")),
        ("USD to INR rate?", ("USD", "SGD")),
        ("Verify IFSC SBIN0000691", ("SBIN0000691",)),
    ]
    for prompt_text, expected_tokens in prompts_and_checks:
        res = client.post("/api/process-voice", json={"text": prompt_text, "language": "en-IN"})
        assert res.status_code == 200, f"Prompt failed HTTP: {prompt_text}"
        body = res.json()
        assert body["type"] == "query", f"Prompt misclassified as {body['type']}: {prompt_text}"
        ans = body["response"]
        assert any(tok in ans for tok in expected_tokens), f"Unexpected answer for '{prompt_text}': {ans}"


def test_tts_all_five_character_voices(client):
    import shutil

    expected = {
        "Riya": ("hi-IN-SwaraNeural", "Lekha"),
        "Chetana": ("en-IN-NeerjaExpressiveNeural", "Tara"),
        "Kabir": ("hi-IN-MadhurNeural", "Rishi"),
        "Meera": ("en-IN-NeerjaNeural", "Vani"),
        "Kalpana": ("en-US-JennyNeural", "Samantha"),
    }
    for persona_id, (neural_voice, fallback_voice) in expected.items():
        res = client.post(
            "/api/tts",
            json={
                "text": f"Namaste, main {persona_id} hoon. Aaj ₹1,500 bikri hui.",
                "persona_id": persona_id,
                "language": "hi-IN",
            },
        )
        if res.status_code == 501 and not shutil.which("say"):
            pytest.skip("Neither studio/neural TTS nor macOS 'say' is reachable in this environment")
        assert res.status_code == 200
        ctype = res.headers.get("content-type", "")
        assert ctype.startswith("audio/wav") or ctype.startswith("audio/mpeg")
        voice_hdr = res.headers.get("x-avatar-voice", "")
        assert voice_hdr.startswith("kokoro:") or voice_hdr in (neural_voice, fallback_voice)
        assert len(res.content) > 1000
        if ctype.startswith("audio/wav"):
            assert res.content[:4] == b"RIFF"
        else:
            # Valid MP3 frame sync (0xFF 0xE0 mask) or ID3 tag
            assert res.content[:3] == b"ID3" or (res.content[0] == 0xFF and (res.content[1] & 0xE0) == 0xE0)

    # Second identical call should hit the in-memory LRU cache instantly
    cached = client.post(
        "/api/tts",
        json={
            "text": "Namaste, main Riya hoon. Aaj ₹1,500 bikri hui.",
            "persona_id": "Riya",
            "language": "hi-IN",
        },
    )
    assert cached.status_code == 200
    assert cached.headers.get("x-tts-cache") == "HIT"

    # Long (>1400 chars) and symbol-only inputs never return 400 or 422
    long_text = "GSTR-3B filing summary and financial analysis complete. " * 30
    res_long = client.post("/api/tts", json={"text": long_text, "persona_id": "Kalpana", "language": "en-IN"})
    assert res_long.status_code == 200
    assert len(res_long.content) > 1000

    res_emoji = client.post("/api/tts", json={"text": "🔥🔥🙏✨", "persona_id": "Kabir", "language": "hi-IN"})
    assert res_emoji.status_code == 200
    assert len(res_emoji.content) > 500


def test_every_prompt_across_all_five_avatars(client):
    personas = ["Riya", "Chetana", "Kabir", "Meera", "Kalpana"]

    # 1. Every avatar knows her/his own role when asked directly
    for persona in personas:
        r = client.post(
            "/api/process-voice",
            json={"text": "Who are you and what do you handle?", "language": "hi-IN", "persona_id": persona},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["type"] == "query"
        assert persona in body["response"], f"{persona} failed self-identification: {body['response']}"

    # 2. Math, finance formulas, FX conversions, clock, multilingual greetings & concepts never leak false ledger rows
    universal_prompts = [
        ("Calculate 250 * 48 + 1200", ("13,200",)),
        ("15% of 8000", ("1,200",)),
        ("Add 18% GST to 1000", ("180", "1,180")),
        ("Remove 18% GST from 1180", ("1,000", "180")),
        ("20% discount on 4800", ("960", "3,840")),
        ("EMI on 150000 at 14% for 12 months", ("13,468", "13,469")),
        ("Margin cost 400 sell 550", ("150", "27.3%", "37.5%")),
        ("Compound interest on 100000 at 10% for 2 years", ("21,000", "121,000")),
        ("Convert 250 USD to INR", ("250 USD", "INR")),
        ("100 km to miles", ("62.14 miles",)),
        ("37 celsius to fahrenheit", ("98.60", "98.6")),
        ("What time is it right now?", ("IST",)),
        ("Vanakkam", ("Vanakkam",)),
        ("Tell me a joke", ("ledger", "GST", "VoiceKhata", "kal")),
        ("What is working capital?", ("Current Assets", "Current Liabilities")),
        ("Draft a whatsapp reminder message for 5000", ("WhatsApp reminder draft", "5000")),
        ("Who is Sundar Pichai?", ("Google", "Pichai", "India", "CEO")),
    ]
    for idx, (prompt_text, expected_tokens) in enumerate(universal_prompts):
        active_persona = personas[idx % len(personas)]
        res = client.post(
            "/api/process-voice",
            json={"text": prompt_text, "language": "hi-IN", "persona_id": active_persona},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["type"] == "query", f"Prompt '{prompt_text}' misclassified as {body['type']}"
        assert "par koi udhaar baaki nahi" not in body["response"].lower()
        assert any(tok.lower() in body["response"].lower() for tok in expected_tokens), (
            f"Prompt '{prompt_text}' ({active_persona}) gave unexpected response: {body['response']}"
        )


def test_flagship_open_mic_demo_prompts(client):
    # Prompt 1 (Hinglish & Devanagari Chrome STT variants)
    for variant in (
        "Sharma ji ko sawa hazaar atta udhaar diya",
        "शर्मा जी को सवा हजार आटा उधार दिया",
    ):
        res = client.post("/api/process-voice", json={"text": variant, "language": "hi-IN", "persona_id": "Riya"})
        assert res.status_code == 200
        d = res.json()
        assert d["type"] == "entry"
        assert d["parsed"]["type"] == "credit"
        assert d["parsed"]["total_amount"] == 1250.0

    # English UPI variant ("Google Pay" -> upi)
    res_gpay = client.post(
        "/api/process-voice",
        json={"text": "Sold 4200 Basmati Rice to Patel Kirana via Google Pay", "language": "en-IN", "persona_id": "Riya"},
    )
    assert res_gpay.status_code == 200
    gpay_d = res_gpay.json()
    assert gpay_d["parsed"]["type"] == "sale"
    assert gpay_d["parsed"]["payment_mode"] == "upi"
    assert gpay_d["parsed"]["total_amount"] == 4200.0

    # Prompt 2 (Daily summary & Udhaar lookup across Hinglish, Devanagari, and English)
    for q_text, expected in (
        ("Aaj kaisa raha?", ("bikri", "munafa", "payscore")),
        ("आज कैसा रहा?", ("bikri", "munafa", "payscore")),
        ("Who owes me money?", ("udhaar", "sharma")),
    ):
        q_res = client.post("/api/process-voice", json={"text": q_text, "language": "hi-IN", "persona_id": "Kabir"})
        assert q_res.status_code == 200
        qd = q_res.json()
        assert qd["type"] == "query"
        assert "hsn 5007" not in qd["response"].lower()
        assert any(tok in qd["response"].lower() for tok in expected), qd["response"]







