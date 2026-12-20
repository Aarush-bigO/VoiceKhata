"""VoiceKhata — Voice-Powered Business Brain & AI Agent Control Plane for Bharat.

Zero-key startup (SQLite WAL + Compositional Hinglish NLU + Muneem Watchdog).
Upgrades automatically to Groq LLM / Whisper when GROQ_API_KEY is supplied.
"""

import asyncio
import os
import json
import shutil
import tempfile
import time
from collections import OrderedDict
from datetime import timedelta
from typing import Literal, Optional
from contextlib import asynccontextmanager

import httpx
try:
    import edge_tts
except ImportError:  # pragma: no cover - optional fallback if offline minimal env
    edge_tts = None
from fastapi import (
    FastAPI,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    Query,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, text, case
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from starlette.concurrency import run_in_threadpool

load_dotenv()

from database import (
    init_db,
    get_db,
    SessionLocal,
    LedgerEntry,
    Customer,
    AgentProfile,
    AgentActionLog,
    StoreSettings,
    utcnow,
)
from voice_processor import (
    fallback_parse,
    llm_parse,
    parse_voice_clauses,
    generate_voice_response,
    _sanitize_parsed,
)
from watchdog import (
    ist_today_utc_start,
    get_or_create_settings,
    build_upi_uri,
    generate_escalated_reminder,
    check_entry_anomalies,
    build_morning_briefing,
    compute_real_forecast,
)
from intelligence import (
    SCHEMES_DATA,
    detect_ledger_anomalies,
    fetch_live_fx_inr,
    get_mandi_and_inventory_pulse,
    get_provider_matrix,
    lookup_hsn_catalog,
    recommend_udhaar_action,
    record_collection_outcome,
    sanitize_and_normalize_tts,
    search_enterprise_kb,
    solve_universal_prompt,
    telemetry,
    verify_ifsc_live,
)
from massive_db import db as massive_kb
from mcp_router import mcp_router
from kokoro_tts import get_kokoro, synthesize_kokoro_studio_wav


COMPANY_GOAL = "Zero Udhaar Leakage & 100% GSTR-3B Readiness"

DEFAULT_AGENT_PROFILES = [
    {
        "slug": "muneem-voice",
        "name": "Muneem Voice",
        "role": "Hinglish Speech & NLU Coordinator",
        "reports_to": "Owner (CFO Board)",
        "goal": "Capture every spoken or scanned transaction in under 100ms",
        "adapter_type": "local_nlu",
        "budget_label": "Zero-Key / Groq",
        "monthly_budget_units": 500,
        "initial_units": 12,
    },
    {
        "slug": "udhaar-collector",
        "name": "Udhaar Collector",
        "role": "Credit Risk & WhatsApp Collector",
        "reports_to": "Muneem Voice",
        "goal": "Recover overdue udhaar safely via owner-approved reminders",
        "adapter_type": "whatsapp_gate",
        "budget_label": "Approval Gated",
        "monthly_budget_units": 120,
        "initial_units": 4,
    },
    {
        "slug": "gst-autopilot",
        "name": "GST Autopilot",
        "role": "HSN Classifier & GSTR-3B Autopilot",
        "reports_to": "Muneem Voice",
        "goal": "Maintain 100% HSN tagging & ITC reconciliation",
        "adapter_type": "tax_rules",
        "budget_label": "Auto-Run",
        "monthly_budget_units": 400,
        "initial_units": 9,
    },
    {
        "slug": "cashflow-forecaster",
        "name": "Cashflow Forecaster",
        "role": "30-Day Festival & Liquidity Model",
        "reports_to": "Muneem Voice",
        "goal": "Alert before inventory cash crunches & grow PayScore",
        "adapter_type": "forecast_engine",
        "budget_label": "Auto-Run",
        "monthly_budget_units": 200,
        "initial_units": 5,
    },
    {
        "slug": "muneem-watchdog",
        "name": "Muneem Watchdog",
        "role": "Duplicate & Expense Spike Guard",
        "reports_to": "Owner (CFO Board)",
        "goal": "Block duplicate bills and abnormal expense spikes in real time",
        "adapter_type": "anomaly_guard",
        "budget_label": "Safety Gate",
        "monthly_budget_units": 300,
        "initial_units": 7,
    },
]


def ensure_agent_profiles(db: Session, reset: bool = False) -> list[AgentProfile]:
    """Ensure the Paperclip-style 5-agent org chart exists in SQLite."""
    now = utcnow()
    if reset:
        db.query(AgentProfile).delete()
        db.flush()

    existing = {p.slug: p for p in db.query(AgentProfile).all()}
    for idx, spec in enumerate(DEFAULT_AGENT_PROFILES):
        if spec["slug"] not in existing:
            db.add(
                AgentProfile(
                    slug=spec["slug"],
                    name=spec["name"],
                    role=spec["role"],
                    reports_to=spec["reports_to"],
                    goal=spec["goal"],
                    adapter_type=spec["adapter_type"],
                    budget_label=spec["budget_label"],
                    status="active",
                    monthly_budget_units=spec["monthly_budget_units"],
                    units_used=spec["initial_units"],
                    last_heartbeat_at=now - timedelta(minutes=8 + idx * 4),
                )
            )
    db.flush()
    order_map = {spec["slug"]: i for i, spec in enumerate(DEFAULT_AGENT_PROFILES)}
    profiles = db.query(AgentProfile).all()
    profiles.sort(key=lambda p: order_map.get(p.slug, 99))
    return profiles


# ── Demo Seeding Helper ──────────────────────────────────────────────
def seed_initial_data(db: Session, force: bool = False):
    """Populate realistic Indian kirana/SMB demo data atomically."""
    if not force and db.query(LedgerEntry).count() > 0:
        ensure_agent_profiles(db, reset=False)
        db.commit()
        return

    if force:
        db.query(LedgerEntry).delete()
        db.query(Customer).delete()
        db.query(AgentActionLog).delete()

    ensure_agent_profiles(db, reset=force)
    get_or_create_settings(db)
    now = utcnow()
    sample_entries = [
        LedgerEntry(
            customer_name="Sharma Ji",
            item_description="Atta, Chawal",
            total_amount=8000,
            paid_amount=0,
            due_amount=8000,
            entry_type="credit",
            payment_mode="credit",
            hsn_code="1006",
            gst_rate=5.0,
            raw_voice_text="Sharma ji ka 8000 rupay chawal atta udhaar",
            created_at=now - timedelta(days=6),
            is_settled=False,
        ),
        LedgerEntry(
            customer_name="Verma Store",
            item_description="Tel, Cheeni",
            total_amount=5400,
            paid_amount=1400,
            due_amount=4000,
            entry_type="credit",
            payment_mode="credit",
            hsn_code="1507",
            gst_rate=5.0,
            raw_voice_text="Verma Store ko 5400 ka tel cheeni diya 1400 jama",
            created_at=now - timedelta(days=3),
            is_settled=False,
        ),
        LedgerEntry(
            customer_name="Priya Textiles",
            item_description="Saree, Kapda",
            total_amount=6500,
            paid_amount=6500,
            due_amount=0,
            entry_type="sale",
            payment_mode="upi",
            hsn_code="5407",
            gst_rate=5.0,
            raw_voice_text="Priya Textiles se 6500 UPI mila",
            created_at=now - timedelta(hours=3),
            is_settled=True,
        ),
        LedgerEntry(
            customer_name="Gupta Traders",
            item_description="Stock",
            total_amount=4500,
            paid_amount=4500,
            due_amount=0,
            entry_type="expense",
            payment_mode="upi",
            hsn_code="2106",
            gst_rate=5.0,
            raw_voice_text="Gupta Traders se 4500 stock kharida",
            created_at=now - timedelta(hours=2),
            is_settled=True,
        ),
        LedgerEntry(
            customer_name="Ramesh Bhai",
            item_description="Chai, Biscuit, Ghee",
            total_amount=2250,
            paid_amount=2250,
            due_amount=0,
            entry_type="sale",
            payment_mode="cash",
            hsn_code="0405",
            gst_rate=12.0,
            raw_voice_text="Ramesh bhai 2250 cash bikri",
            created_at=now - timedelta(minutes=35),
            is_settled=True,
        ),
    ]

    # Rich 28-day multi-category Indian Kirana & Textile historical ledger (all prior-day settled)
    historical_specs = [
        ("Patel Kirana", "Basmati Rice, Pulses", 6800, "sale", "upi", "1006", 5.0, 2),
        ("Lakshmi Silk Emporium", "Banarasi Silk Saree", 12400, "invoice", "upi", "5007", 5.0, 3),
        ("Metro Wholesale", "Bulk Sugar & Oil", 8200, "expense", "upi", "1507", 5.0, 4),
        ("Anand Sweets", "Pure Cow Ghee, Besan", 5400, "sale", "upi", "0405", 12.0, 5),
        ("Kisan Dairy Farm", "Milk & Paneer Supply", 3600, "expense", "cash", "0406", 5.0, 6),
        ("Jain Masala Store", "Spices & Tea Assortment", 4950, "sale", "upi", "0910", 5.0, 7),
        ("Navrang Garments", "Cotton Suiting Fabric", 9200, "invoice", "upi", "5208", 5.0, 8),
        ("Electricity Board", "Shop Commercial Bijli Bill", 2850, "expense", "upi", "9986", 0.0, 9),
        ("Bharat Agro Traders", "Wheat Flour (Atta) 100kg", 4100, "sale", "cash", "1101", 0.0, 10),
        ("Shree Ganesh Agencies", "Soap & Shampoo Cartons", 6150, "expense", "upi", "3401", 18.0, 11),
        ("City Hardware", "Packaging Cartons & Tape", 2400, "expense", "upi", "4819", 18.0, 12),
        ("Patel Kirana", "Mustard Oil & Sugar", 5100, "sale", "upi", "1507", 5.0, 13),
        ("Lakshmi Silk Emporium", "Festive Kurtis & Dress", 8700, "sale", "upi", "6204", 5.0, 14),
        ("Sunita Landlord", "Shop Monthly Rent", 11000, "expense", "upi", "9972", 18.0, 15),
        ("Anand Sweets", "Tea Leaf & Biscuits", 3900, "sale", "cash", "1905", 18.0, 16),
        ("Jain Masala Store", "Premium Turmeric & Masala", 4400, "sale", "upi", "0910", 5.0, 17),
        ("Metro Wholesale", "Packaged Beverage Cases", 5800, "expense", "upi", "2202", 28.0, 18),
        ("Navrang Garments", "Synthetic Shawls Lot", 7600, "invoice", "upi", "6214", 5.0, 19),
        ("Kisan Dairy Farm", "Butter & Fresh Paneer", 3200, "sale", "upi", "0406", 5.0, 20),
        ("Bharat Agro Traders", "Sona Masoori Rice", 7300, "sale", "cash", "1006", 5.0, 21),
        ("Shree Ganesh Agencies", "FMCG Refill Lot", 4900, "expense", "upi", "2106", 5.0, 22),
        ("Patel Kirana", "Settlement Received", 4500, "payment", "upi", "9971", 0.0, 23),
        ("Lakshmi Silk Emporium", "Silk Dupatta Return", 1100, "refund", "upi", "5007", 5.0, 24),
        ("Anand Sweets", "Refined Sunflower Oil", 6200, "sale", "upi", "1507", 5.0, 25),
        ("City Hardware", "POS Thermal Printer", 4800, "expense", "upi", "8471", 18.0, 26),
        ("Jain Masala Store", "Assam CTC Tea 20kg", 5600, "sale", "upi", "0902", 5.0, 27),
    ]
    for cname, item, amt, etype, pmode, hsn, rate, days_ago in historical_specs:
        sample_entries.append(
            LedgerEntry(
                customer_name=cname,
                item_description=item,
                total_amount=amt,
                paid_amount=amt,
                due_amount=0,
                entry_type=etype,
                payment_mode=pmode,
                hsn_code=hsn,
                gst_rate=rate,
                raw_voice_text=f"{cname}: {item} ₹{amt}",
                created_at=now - timedelta(days=days_ago, hours=4),
                is_settled=True,
            )
        )

    db.add_all(sample_entries)

    customers = [
        Customer(
            name="Sharma Ji",
            phone="+91-9876543210",
            total_credit=8000,
            total_paid=0,
            total_due=8000,
            reminder_count=1,
            last_transaction=now - timedelta(days=6),
        ),
        Customer(
            name="Verma Store",
            phone="+91-9811223344",
            total_credit=5400,
            total_paid=1400,
            total_due=4000,
            reminder_count=0,
            last_transaction=now - timedelta(days=3),
        ),
        Customer(
            name="Priya Textiles",
            phone="+91-9988776655",
            total_credit=6500,
            total_paid=6500,
            total_due=0,
            reminder_count=0,
            last_transaction=now - timedelta(hours=3),
        ),
        Customer(
            name="Ramesh Bhai",
            phone="+91-9123456780",
            total_credit=2250,
            total_paid=2250,
            total_due=0,
            reminder_count=0,
            last_transaction=now - timedelta(minutes=35),
        ),
        Customer(name="Patel Kirana", phone="+91-9820112233", total_credit=16400, total_paid=16400, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=2)),
        Customer(name="Lakshmi Silk Emporium", phone="+91-9845001122", total_credit=21100, total_paid=21100, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=3)),
        Customer(name="Anand Sweets", phone="+91-9810223344", total_credit=15500, total_paid=15500, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=5)),
        Customer(name="Jain Masala Store", phone="+91-9871334455", total_credit=14950, total_paid=14950, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=7)),
        Customer(name="Navrang Garments", phone="+91-9899445566", total_credit=16800, total_paid=16800, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=8)),
        Customer(name="Bharat Agro Traders", phone="+91-9833556677", total_credit=11400, total_paid=11400, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=10)),
        Customer(name="Kisan Dairy Farm", phone="+91-9867667788", total_credit=3200, total_paid=3200, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=20)),
        Customer(name="City Hardware", phone="+91-9819778899", total_credit=7200, total_paid=7200, total_due=0, reminder_count=0, last_transaction=now - timedelta(days=12)),
    ]
    db.add_all(customers)

    agent_logs = [
        AgentActionLog(
            agent_name="Udhaar Collector",
            action_title="Drafted Hindi WhatsApp Reminder for Sharma Ji",
            summary="6 days overdue (₹8,000). Thompson Bandit recommends whatsapp_text / morning_9am.",
            status="awaiting_approval",
            amount_inr=8000,
            latency_ms=14,
            requires_approval=True,
            target_customer="Sharma Ji",
            created_at=now - timedelta(minutes=20),
        ),
        AgentActionLog(
            agent_name="GST Autopilot",
            action_title="Auto-classified 31 monthly transactions across 14 HSN/SAC codes",
            summary="Computed Output GST, Input ITC on wholesale cartons/utilities & verified GSTR-3B readiness.",
            status="completed",
            amount_inr=2840,
            latency_ms=8,
            requires_approval=False,
            created_at=now - timedelta(minutes=15),
        ),
        AgentActionLog(
            agent_name="Muneem Watchdog",
            action_title="Completed 28-day Z-score statistical spike & duplicate sweep",
            summary="Audited all sales, rent, wholesale stock & high-concentration udhaar limits.",
            status="completed",
            amount_inr=11000,
            latency_ms=9,
            requires_approval=False,
            created_at=now - timedelta(minutes=12),
        ),
        AgentActionLog(
            agent_name="Cashflow Forecaster",
            action_title="Updated 30-day rolling festival liquidity & MUDRA eligibility model",
            summary="Synced 28-day daily run-rate + APMC commodity margin buffers.",
            status="completed",
            amount_inr=150000,
            latency_ms=11,
            requires_approval=False,
            created_at=now - timedelta(minutes=10),
        ),
        AgentActionLog(
            agent_name="Muneem Voice",
            action_title="Indexed 30,433-record Sovereign Indic Knowledge Engine",
            summary="FMCG FEFO SKUs, APMC Mandi rates, UPI dispute SLAs, HSN catalog & MCP JSON-RPC online.",
            status="completed",
            amount_inr=0,
            latency_ms=4,
            requires_approval=False,
            created_at=now - timedelta(minutes=6),
        ),
    ]
    db.add_all(agent_logs)
    db.commit()


async def _warm_kokoro_studio_greetings() -> None:
    """Warm Kokoro-82M ONNX engine & pre-cache the 5 avatar greetings cleanly in background."""
    if os.getenv("PYTEST_CURRENT_TEST"):
        return
    await run_in_threadpool(get_kokoro)
    greetings = {
        "Riya": "Namaste! Main Riya hoon, aapki Muneem CFO. Boliye, aaj kya hisaab likhna hai?",
        "Chetana": "Hey there! I am Chetana. Tell me any quick sale or stock item, and I will log it right away.",
        "Kabir": "Namaste! Main Kabir hoon. Udhaar vasooli aur PayScore badhaane ke liye, bas naam boliye.",
        "Meera": "Hi! I am Meera, handling your GST invoices, HSN matching, and GSTR-3B returns seamlessly.",
        "Kalpana": "Good day! I am Kalpana, your studio financial advisor. Ask me for any forecast or team briefing.",
    }
    for pid, txt in greetings.items():
        spoken = _trim_for_speech(sanitize_and_normalize_tts(txt))
        key = (pid, spoken)
        if key in _TTS_CACHE:
            continue
        async with _KOKORO_SEM:
            res = await run_in_threadpool(synthesize_kokoro_studio_wav, spoken, pid)
        if res:
            wav_bytes, vname = res
            _TTS_CACHE[key] = (wav_bytes, "audio/wav", vname)
            while len(_TTS_CACHE) > _TTS_CACHE_MAX:
                _TTS_CACHE.popitem(last=False)


# ── Lifespan ─────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        try:
            seed_initial_data(db, force=False)
        except IntegrityError:
            db.rollback()
    finally:
        db.close()
    warm_task = asyncio.create_task(_warm_kokoro_studio_greetings())
    print("🎤 VoiceKhata backend is live!")
    yield
    if not warm_task.done():
        warm_task.cancel()


app = FastAPI(
    title="VoiceKhata API",
    description="Voice-Powered Business Brain & Agent Control Plane for Bharat",
    version="2.1.0",
    lifespan=lifespan,
)

cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(mcp_router)


# ── Pydantic Models ──────────────────────────────────────────────────
class VoiceInput(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language: Literal["hi-IN", "en-IN"] = "hi-IN"
    persona_id: str = Field(default="Riya", max_length=32)


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    persona_id: str = Field(default="Riya", max_length=32)
    language: Literal["hi-IN", "en-IN", "en-US"] = "hi-IN"


PERSONA_TTS_PROFILES: dict[str, dict[str, str]] = {
    "Riya": {"neural": "hi-IN-SwaraNeural", "neural_rate": "-3%", "neural_volume": "+18%", "voice": "Lekha", "rate": "182"},
    "Chetana": {"neural": "en-IN-NeerjaExpressiveNeural", "neural_rate": "+2%", "neural_volume": "+4%", "voice": "Tara", "rate": "196"},
    "Kabir": {"neural": "hi-IN-MadhurNeural", "neural_rate": "-4%", "neural_volume": "-18%", "voice": "Rishi", "rate": "172"},
    "Meera": {"neural": "en-IN-NeerjaNeural", "neural_rate": "-2%", "neural_volume": "+12%", "voice": "Vani", "rate": "184"},
    "Kalpana": {"neural": "en-US-JennyNeural", "neural_rate": "-4%", "neural_volume": "+8%", "voice": "Samantha", "rate": "176"},
}
_TTS_CACHE: OrderedDict[tuple[str, str], tuple[bytes, str, str]] = OrderedDict()
_TTS_CACHE_MAX = 64
_KOKORO_SEM = asyncio.Semaphore(2)


class BatchEntryInput(BaseModel):
    type: Literal["credit", "payment", "sale", "expense", "invoice", "refund"] = "credit"
    customer_name: str = Field(default="Walk-in Customer", min_length=1, max_length=120)
    item_description: str = Field(default="Kirana Goods", max_length=200)
    total_amount: float = Field(..., gt=0)
    paid_amount: float = Field(default=0.0, ge=0)
    due_amount: float = Field(default=0.0, ge=0)
    payment_mode: Literal["cash", "upi", "credit"] = "cash"
    hsn_code: str = Field(default="2106", max_length=12)
    gst_rate: float = Field(default=5.0, ge=0, le=28)
    raw_text: str = Field(default="", max_length=500)


class SettingsUpdate(BaseModel):
    shop_name: str = Field(..., min_length=2, max_length=120)
    upi_vpa: str = Field(..., min_length=3, max_length=120)
    gstin: str = Field(default="", max_length=20)


class AgentToggleInput(BaseModel):
    status: Optional[Literal["active", "paused"]] = None


class AgentBudgetUpdate(BaseModel):
    monthly_budget_units: int = Field(..., ge=10, le=10000)
    reset_usage: bool = False


# ── Helper Functions ─────────────────────────────────────────────────
def upsert_customer(db: Session, name: str, amount: float, paid: float, entry_type: str):
    """Create or update customer balance record cleanly inside current transaction."""
    if entry_type == "expense":
        return None

    customer = db.query(Customer).filter(func.lower(Customer.name) == name.lower()).first()
    if not customer:
        customer = Customer(
            name=name,
            phone="",
            total_credit=0.0,
            total_paid=0.0,
            total_due=0.0,
        )
        db.add(customer)
        db.flush()

    if entry_type == "credit":
        customer.total_credit += amount
        customer.total_paid += paid
    elif entry_type in ("sale", "invoice"):
        customer.total_credit += amount
        customer.total_paid += amount
    elif entry_type == "payment":
        customer.total_paid += paid
    elif entry_type == "refund":
        customer.total_credit = max(0.0, customer.total_credit - amount)

    customer.total_due = max(0.0, customer.total_credit - customer.total_paid)
    customer.last_transaction = utcnow()
    return customer


def recompute_customer_totals(db: Session, customer_name: str):
    """Recompute customer totals accurately from remaining LedgerEntry rows."""
    customer = db.query(Customer).filter(func.lower(Customer.name) == customer_name.lower()).first()
    if not customer:
        return
    rows = (
        db.query(LedgerEntry)
        .filter(func.lower(LedgerEntry.customer_name) == customer_name.lower())
        .all()
    )
    credit = 0.0
    paid = 0.0
    latest = customer.created_at
    for r in rows:
        if r.entry_type in ("credit", "sale", "invoice"):
            credit += r.total_amount
            paid += r.paid_amount
        elif r.entry_type == "payment":
            paid += r.paid_amount
        elif r.entry_type == "refund":
            credit = max(0.0, credit - r.total_amount)
        if r.created_at and (latest is None or r.created_at > latest):
            latest = r.created_at
    customer.total_credit = credit
    customer.total_paid = paid
    customer.total_due = max(0.0, credit - paid)
    customer.last_transaction = latest


def try_consume_agent_unit(db: Session, agent_name: str) -> tuple[bool, Optional[AgentProfile], str]:
    """Enforce Paperclip budget & pause governance before specialist execution."""
    profile = db.query(AgentProfile).filter(AgentProfile.name == agent_name).first()
    if not profile:
        return True, None, "ok"
    if profile.status == "paused":
        return False, profile, "paused"
    if profile.units_used >= profile.monthly_budget_units:
        profile.status = "budget_exceeded"
        return False, profile, "budget_exceeded"

    profile.units_used += 1
    profile.last_heartbeat_at = utcnow()
    if profile.units_used >= profile.monthly_budget_units:
        profile.status = "budget_exceeded"
    return True, profile, "ok"


def record_agent_logs(db: Session, parsed: dict):
    """Append Paperclip-style specialist agent audit events (flushed inside caller tx)."""
    etype = parsed.get("type", "credit")
    name = parsed.get("customer_name") or "Customer"
    amount = parsed.get("total_amount", 0.0)
    due = parsed.get("due_amount", 0.0)
    latency = parsed.get("latency_ms", 12)
    hsn = parsed.get("hsn_code", "2106")

    try_consume_agent_unit(db, "Muneem Voice")
    logs = [
        AgentActionLog(
            agent_name="Muneem Voice",
            action_title=f"Parsed intent '{etype}' via {parsed.get('engine', 'NLU')}",
            summary=(parsed.get("raw_text") or "")[:120],
            status="completed",
            amount_inr=amount,
            latency_ms=latency,
            requires_approval=False,
            target_customer=name,
        )
    ]

    if etype == "credit" and due > 0:
        allowed, _, reason = try_consume_agent_unit(db, "Udhaar Collector")
        if allowed:
            logs.append(
                AgentActionLog(
                    agent_name="Udhaar Collector",
                    action_title=f"Queued WhatsApp reminder draft for {name}",
                    summary=f"Pending ₹{int(due):,} tracked. Awaiting owner approval before dispatch.",
                    status="awaiting_approval",
                    amount_inr=due,
                    latency_ms=9,
                    requires_approval=True,
                    target_customer=name,
                )
            )
        else:
            logs.append(
                AgentActionLog(
                    agent_name="Udhaar Collector",
                    action_title=f"Skipped WhatsApp draft for {name} ({reason})",
                    summary="Governance guard prevented auto-queue because agent is paused or reached budget cap.",
                    status="rejected",
                    amount_inr=due,
                    latency_ms=2,
                    requires_approval=False,
                    target_customer=name,
                )
            )
    elif etype in ("sale", "expense", "payment", "invoice", "refund"):
        allowed, _, reason = try_consume_agent_unit(db, "GST Autopilot")
        if allowed:
            logs.append(
                AgentActionLog(
                    agent_name="GST Autopilot",
                    action_title=f"Tagged HSN {hsn} ({parsed.get('gst_rate', 5)}% GST)",
                    summary=f"{name} • ₹{int(amount):,} updated in GSTR-3B ledger.",
                    status="completed",
                    amount_inr=amount,
                    latency_ms=6,
                    requires_approval=False,
                    target_customer=name,
                )
            )
        else:
            logs.append(
                AgentActionLog(
                    agent_name="GST Autopilot",
                    action_title=f"Skipped GST audit log ({reason})",
                    summary=f"Ledger saved safely; GST Autopilot is {reason}.",
                    status="rejected",
                    amount_inr=amount,
                    latency_ms=2,
                    requires_approval=False,
                    target_customer=name,
                )
            )

    db.add_all(logs)


def compute_payscore_from_sql(db: Session) -> dict:
    """Compute transaction-native credit health score (0-100) via SQL aggregates (O(1) memory)."""
    cust_agg = db.query(
        func.coalesce(func.sum(Customer.total_credit), 0.0),
        func.coalesce(func.sum(Customer.total_paid), 0.0),
    ).one()
    total_credit = float(cust_agg[0]) or 1.0
    total_paid = float(cust_agg[1])

    entry_agg = db.query(
        func.count(LedgerEntry.id),
        func.coalesce(func.sum(case((LedgerEntry.payment_mode == "upi", 1), else_=0)), 0),
    ).one()
    total_entries = int(entry_agg[0] or 0)
    digital_count = int(entry_agg[1] or 0)

    repayment_ratio = min(1.0, total_paid / total_credit)
    digital_ratio = digital_count / max(1, total_entries)

    score = int(min(96, max(45, 52 + repayment_ratio * 30 + digital_ratio * 14 + min(8, total_entries))))
    tier = "Loan Eligible (14% APR)" if score >= 70 else "Building Credit"
    eligible_limit = 50000 if score < 70 else (150000 if score < 82 else 300000)

    return {
        "score": score,
        "tier": tier,
        "eligible_loan_inr": eligible_limit,
        "repayment_pct": int(repayment_ratio * 100),
        "digital_mix_pct": int(digital_ratio * 100),
        "regularity_pct": min(98, 65 + total_entries * 3),
    }


def get_dashboard_data(db: Session) -> dict:
    """Calculate IST-aligned P&L stats using bounded SQL queries instead of full table loads."""
    today = ist_today_utc_start()
    today_entries = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.created_at >= today)
        .order_by(desc(LedgerEntry.created_at))
        .all()
    )

    sales_today = sum(
        e.total_amount for e in today_entries if e.entry_type in ("sale", "credit", "invoice")
    ) - sum(e.total_amount for e in today_entries if e.entry_type == "refund")
    expense_today = sum(e.total_amount for e in today_entries if e.entry_type == "expense")
    payments_today = sum(
        e.paid_amount for e in today_entries if e.entry_type in ("payment", "sale", "invoice", "credit")
    )
    upi_today = sum(
        e.paid_amount for e in today_entries if e.payment_mode == "upi" and e.entry_type != "expense"
    )
    cash_today = sum(
        e.paid_amount for e in today_entries if e.payment_mode == "cash" and e.entry_type != "expense"
    )
    credit_today = sum(e.due_amount for e in today_entries if e.entry_type == "credit")

    total_customers = int(db.query(func.count(Customer.id)).scalar() or 0)
    total_outstanding = float(
        db.query(func.coalesce(func.sum(Customer.total_due), 0.0))
        .filter(Customer.total_due > 0)
        .scalar()
        or 0.0
    )
    due_customers = (
        db.query(Customer)
        .filter(Customer.total_due > 0)
        .order_by(desc(Customer.total_due))
        .limit(6)
        .all()
    )

    settings = get_or_create_settings(db)
    top_debtors = []
    for c in due_customers:
        rem = generate_escalated_reminder(c, settings.upi_vpa, settings.shop_name)
        top_debtors.append(
            {
                "id": c.id,
                "name": c.name,
                "phone": c.phone,
                "due": c.total_due,
                "days_overdue": max(0, (utcnow() - (c.last_transaction or utcnow())).days),
                "reminder_count": c.reminder_count,
                "upi_uri": rem["upi_uri"],
                "whatsapp_url": rem["whatsapp_url"],
                "tone": rem["tier"],
            }
        )

    payscore = compute_payscore_from_sql(db)
    if top_debtors:
        top = top_debtors[0]
        nudge = (
            f"Apni Awaaz Tip: {top['name']} par ₹{int(top['due']):,} udhaar {top['days_overdue']} din se baaki hai. "
            f"Aaj UPI mix {payscore['digital_mix_pct']}% raha — PayScore {payscore['score']}/100!"
        )
    else:
        nudge = f"Shabaash! Koi pending udhaar nahi hai. Aaj ka net munafa ₹{int(sales_today - expense_today):,} raha."

    return {
        "total_sales_today": max(0.0, sales_today),
        "total_expense_today": expense_today,
        "net_profit_today": sales_today - expense_today,
        "total_credit_today": credit_today,
        "total_payments_today": payments_today,
        "upi_today": upi_today,
        "cash_today": cash_today,
        "total_outstanding": total_outstanding,
        "total_customers": total_customers,
        "entries_today": len(today_entries),
        "top_debtors": top_debtors,
        "payscore": payscore,
        "hinglish_nudge": nudge,
    }


def serialize_entry(e: LedgerEntry) -> dict:
    return {
        "id": e.id,
        "customer_name": e.customer_name,
        "item_description": e.item_description,
        "total_amount": e.total_amount,
        "paid_amount": e.paid_amount,
        "due_amount": e.due_amount,
        "entry_type": e.entry_type,
        "payment_mode": e.payment_mode,
        "hsn_code": e.hsn_code,
        "gst_rate": e.gst_rate,
        "raw_voice_text": e.raw_voice_text,
        "created_at": e.created_at.isoformat(),
        "is_settled": e.is_settled,
    }


def _commit_parsed_entry(db: Session, parsed: dict, text: str, language: str) -> tuple[LedgerEntry, list[dict]]:
    """Atomically insert LedgerEntry + Customer update + AgentLog + Watchdog anomaly checks."""
    try:
        entry = LedgerEntry(
            customer_name=parsed.get("customer_name") or "Walk-in Customer",
            item_description=parsed.get("item_description") or "Kirana Goods",
            total_amount=float(parsed.get("total_amount") or 0.0),
            paid_amount=float(parsed.get("paid_amount") or 0.0),
            due_amount=float(parsed.get("due_amount") or 0.0),
            entry_type=parsed.get("type") or "credit",
            payment_mode=parsed.get("payment_mode") or "cash",
            hsn_code=str(parsed.get("hsn_code") or "2106"),
            gst_rate=float(parsed.get("gst_rate") if parsed.get("gst_rate") is not None else 5.0),
            raw_voice_text=text,
            language_detected=language,
            is_settled=float(parsed.get("due_amount") or 0.0) <= 0,
        )
        db.add(entry)
        db.flush()

        upsert_customer(db, entry.customer_name, entry.total_amount, entry.paid_amount, entry.entry_type)
        record_agent_logs(db, parsed)
        warnings = check_entry_anomalies(db, entry)

        db.commit()
        db.refresh(entry)
        return entry, warnings
    except Exception:
        db.rollback()
        raise


async def execute_voice_command(text: str, language: str, db: Session, persona_id: str = "Riya") -> dict:
    """Handle single or multi-command spoken utterances atomically."""
    t0 = time.perf_counter()
    clauses = await parse_voice_clauses(text)

    if len(clauses) > 1:
        # Return batch preview for user confirmation instead of blindly writing multiple rows
        total = sum(c.get("total_amount", 0.0) for c in clauses)
        telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
        return {
            "type": "batch_preview",
            "requires_confirmation": True,
            "actions": clauses,
            "parsed": clauses[0],
            "response": f"{len(clauses)} entries mili (kul {int(total)} rupay). Confirm karke save karein.",
            "stats": await run_in_threadpool(get_dashboard_data, db),
        }

    parsed = clauses[0]

    if parsed.get("type") == "query":
        def _query_tx():
            record_agent_logs(db, parsed)
            db.commit()
            return get_dashboard_data(db)

        stats = await run_in_threadpool(_query_tx)
        solved = await solve_universal_prompt(text, db, parsed, stats, gst_report, cashflow_forecast, persona_id=persona_id)
        telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
        return {
            "type": "query",
            "domain": solved.get("domain", "khata"),
            "response": solved["response"],
            "enterprise_data": solved.get("data"),
            "stats": stats,
            "parsed": parsed,
        }

    if parsed.get("type") == "remind":
        def _remind_tx():
            record_agent_logs(db, parsed)
            db.commit()
            return get_dashboard_data(db)

        stats = await run_in_threadpool(_remind_tx)
        voice_resp = await generate_voice_response(parsed, language, stats=stats)
        telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
        return {
            "type": "remind",
            "response": voice_resp,
            "stats": stats,
            "parsed": parsed,
        }

    if float(parsed.get("total_amount") or 0.0) <= 0:
        has_tx_verb = any(w in text.lower() for w in ("rupay", "rupee", "rs", "udhaar", "udhar", "becha", "sold", "paid", "kharida", "diya", "mila"))
        if not has_tx_verb:
            stats = await run_in_threadpool(get_dashboard_data, db)
            solved = await solve_universal_prompt(text, db, parsed, stats, gst_report, cashflow_forecast, persona_id=persona_id)
            telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
            return {
                "type": "query",
                "domain": solved.get("domain", "khata"),
                "response": solved["response"],
                "enterprise_data": solved.get("data"),
                "parsed": {**parsed, "type": "query"},
                "stats": stats,
            }
        telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
        return {
            "type": "clarification",
            "response": "Amount samajh nahi aaya — kripya rupay batayein, jaise '500 rupay'.",
            "parsed": parsed,
            "stats": await run_in_threadpool(get_dashboard_data, db),
        }

    entry, warnings = await run_in_threadpool(_commit_parsed_entry, db, parsed, text, language)
    stats = await run_in_threadpool(get_dashboard_data, db)
    voice_resp = await generate_voice_response(parsed, language, stats=stats)
    if warnings:
        voice_resp = f"{voice_resp} Dhyan dein: {warnings[0]['message']}"

    telemetry.record_turn_latency((time.perf_counter() - t0) * 1000)
    return {
        "type": "entry",
        "entry": serialize_entry(entry),
        "warnings": warnings,
        "response": voice_resp,
        "parsed": parsed,
        "stats": stats,
    }


# ── REST Endpoints ───────────────────────────────────────────────────
@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        return JSONResponse(status_code=503, content={"status": "unhealthy", "detail": str(exc)})
    has_groq = bool(os.getenv("GROQ_API_KEY", "").strip())
    return {
        "status": "healthy",
        "service": "VoiceKhata",
        "groq_configured": has_groq,
        "mode": "Groq LLM + Hinglish NLU" if has_groq else "Zero-Key Local Hinglish NLU",
        "enterprise_kb_records": massive_kb.total_count(),
        "providers": get_provider_matrix(),
    }


@app.post("/api/process-voice")
async def process_voice(voice_input: VoiceInput, db: Session = Depends(get_db)):
    cleaned = voice_input.text.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Empty voice input")
    return await execute_voice_command(cleaned, voice_input.language, db, persona_id=voice_input.persona_id)


async def _synthesize_edge_neural_mp3(
    spoken: str, neural_voice: str, rate: str = "+0%", volume: str = "+0%"
) -> Optional[bytes]:
    """Synthesize loudness-matched human Neural HD speech via Microsoft Edge neural voices."""
    if edge_tts is None:
        return None
    comm = edge_tts.Communicate(spoken, neural_voice, rate=rate, volume=volume)
    chunks: list[bytes] = []
    async for msg in comm.stream():
        if msg.get("type") == "audio":
            data = msg.get("data")
            if data:
                chunks.append(data)
    audio = b"".join(chunks)
    return audio if audio else None


async def _synthesize_say_wav(spoken: str, profile: dict[str, str]) -> Optional[bytes]:
    """Offline macOS 'say' WAV fallback when network/neural synthesis is unavailable."""
    say_bin = shutil.which("say")
    if not say_bin:
        return None
    tmp_file = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp_path = tmp_file.name
    tmp_file.close()
    try:
        proc = await asyncio.create_subprocess_exec(
            say_bin,
            "-v",
            profile["voice"],
            "-r",
            profile["rate"],
            "-o",
            tmp_path,
            "--data-format=LEI16@22050",
            "--",
            spoken,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        await asyncio.wait_for(proc.wait(), timeout=8.0)
        if proc.returncode != 0:
            return None
        with open(tmp_path, "rb") as f:
            wav_bytes = f.read()
        return wav_bytes if wav_bytes else None
    except asyncio.TimeoutError:
        return None
    finally:
        try:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
        except OSError:
            pass


def _trim_for_speech(text: str, limit: int = 560) -> str:
    """Trim extra-long spoken replies cleanly on a sentence or word boundary for fast neural synthesis."""
    if len(text) <= limit:
        return text
    chunk = text[:limit]
    for sep in (". ", "! ", "? "):
        idx = chunk.rfind(sep)
        if idx >= limit // 3:
            return chunk[: idx + 1].strip()
    sp = chunk.rfind(" ")
    return (chunk[:sp] if sp > 0 else chunk).strip() + "."


@app.post("/api/tts")
async def synthesize_character_tts(req: TtsRequest):
    """Synthesize per-character 24kHz human Studio speech (Kokoro-82M -> Edge Neural -> local WAV)."""
    persona_key = req.persona_id if req.persona_id in PERSONA_TTS_PROFILES else "Riya"
    profile = PERSONA_TTS_PROFILES[persona_key]
    raw_spoken = sanitize_and_normalize_tts(req.text)
    spoken = _trim_for_speech(raw_spoken) if raw_spoken else "Okay!"

    cache_key = (persona_key, spoken)
    if cache_key in _TTS_CACHE:
        _TTS_CACHE.move_to_end(cache_key)
        cached_bytes, cached_mime, cached_voice = _TTS_CACHE[cache_key]
        return Response(
            content=cached_bytes,
            media_type=cached_mime,
            headers={
                "X-Avatar-Voice": cached_voice,
                "X-TTS-Engine": "Kokoro-82M-Studio" if cached_voice.startswith("kokoro:") else "Neural-HD",
                "X-TTS-Cache": "HIT",
            },
        )

    audio_bytes: Optional[bytes] = None
    media_type = "audio/mpeg"
    voice_name = profile["neural"]
    engine_name = "Edge-Neural-HD"

    # Tier 1: Natural Human Indian Neural Voices (Edge Neural HD — Swara/Neerja/Madhur/Jenny)
    for _attempt in range(2):
        try:
            audio_bytes = await asyncio.wait_for(
                _synthesize_edge_neural_mp3(
                    spoken,
                    profile["neural"],
                    rate=profile.get("neural_rate", "+0%"),
                    volume=profile.get("neural_volume", "+0%"),
                ),
                timeout=4.5,
            )
            if audio_bytes:
                break
        except Exception:
            audio_bytes = None

    # Tier 2: Local 24kHz Kokoro-82M Studio Neural offline fallback
    if not audio_bytes:
        try:
            async with _KOKORO_SEM:
                kokoro_res = await run_in_threadpool(synthesize_kokoro_studio_wav, spoken, persona_key)
            if kokoro_res:
                audio_bytes, voice_name = kokoro_res
                media_type = "audio/wav"
                engine_name = "Kokoro-82M-Studio"
        except Exception:
            audio_bytes = None

    # Tier 3: Offline macOS system fallback
    if not audio_bytes:
        engine_name = "macOS-Say-Fallback"
        audio_bytes = await _synthesize_say_wav(spoken, profile)
        media_type = "audio/wav"
        voice_name = profile["voice"]

    if not audio_bytes:
        raise HTTPException(
            status_code=501,
            detail="Human studio & local TTS unavailable; falling back to browser SpeechSynthesis.",
        )

    if engine_name in ("Kokoro-82M-Studio", "Edge-Neural-HD"):
        _TTS_CACHE[cache_key] = (audio_bytes, media_type, voice_name)
        while len(_TTS_CACHE) > _TTS_CACHE_MAX:
            _TTS_CACHE.popitem(last=False)

    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={
            "X-Avatar-Voice": voice_name,
            "X-TTS-Engine": engine_name,
            "X-TTS-Cache": "MISS",
        },
    )


@app.post("/api/process-audio")
async def process_audio(
    audio: UploadFile = File(...),
    language: Literal["hi-IN", "en-IN"] = Form("hi-IN"),
    db: Session = Depends(get_db),
):
    """Optional audio blob transcription endpoint (uses Groq Whisper if key configured)."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        raise HTTPException(
            status_code=501,
            detail="Zero-key mode uses browser Web Speech API directly. Set GROQ_API_KEY for server Whisper transcription.",
        )

    raw_bytes = await audio.read()
    if len(raw_bytes) < 100 or len(raw_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio payload must be between 100 bytes and 10 MB.")

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {groq_key}"},
            data={"model": "whisper-large-v3-turbo", "language": "hi" if language == "hi-IN" else "en"},
            files={"file": (audio.filename or "voice.webm", raw_bytes, audio.content_type or "audio/webm")},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Audio transcription failed")

    transcript = resp.json().get("text", "").strip()
    if not transcript:
        raise HTTPException(status_code=422, detail="Could not transcribe speech from audio")
    return await execute_voice_command(transcript, language, db)


@app.post("/api/process-image")
async def process_image(
    image: Optional[UploadFile] = File(default=None),
    sample_mode: Optional[str] = Form(default=None),
):
    """Snap-a-Khata / Supplier Bill OCR (uses Groq Vision when key set, or sample/zero-key fallback)."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()

    # Built-in realistic demo fixtures for zero-key Snap-a-Khata demos
    if sample_mode == "khata" or (not groq_key and image is None):
        sample_clauses = [
            _sanitize_parsed(fallback_parse("Sharma ji ko 650 rupay ka atta chawal udhaar diya"), "Sharma ji - 650 atta chawal"),
            _sanitize_parsed(fallback_parse("Ramesh Bhai ne 1200 rupay jama kiya"), "Ramesh Bhai - 1200 jama"),
            _sanitize_parsed(fallback_parse("Verma Store ko 950 rupay ka tel cheeni udhaar"), "Verma Store - 950 tel cheeni"),
        ]
        return {"mode": "zero-key-khata-scan", "actions": sample_clauses, "vendor": "Paper Khata Page"}

    if sample_mode == "bill" or not groq_key:
        bill_action = _sanitize_parsed(
            fallback_parse("Gupta Traders se 4800 rupay ka stock tel sabun kharida"),
            "Supplier GST Bill - Gupta Traders ₹4800",
        )
        return {"mode": "zero-key-bill-scan", "actions": [bill_action], "vendor": "Gupta Traders"}

    import base64

    img_bytes = await image.read()
    if len(img_bytes) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 6 MB)")
    b64 = base64.b64encode(img_bytes).decode("ascii")
    mime = image.content_type or "image/jpeg"

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {groq_key}"},
            json={
                "model": "meta-llama/llama-4-scout-17b-16e-instruct",
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": "Extract kirana ledger/bill line items as JSON: {\"actions\": [{\"type\":\"credit|expense|sale\",\"customer_name\":\"...\",\"item_description\":\"...\",\"total_amount\":number,\"hsn_code\":\"2106\",\"gst_rate\":5}]}",
                            },
                            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                        ],
                    }
                ],
                "response_format": {"type": "json_object"},
                "max_tokens": 500,
            },
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Vision OCR call failed")
    parsed_json = json.loads(resp.json()["choices"][0]["message"]["content"])
    actions = [_sanitize_parsed(a, a.get("item_description", "Scanned item")) for a in parsed_json.get("actions", [])]
    return {"mode": "groq-vision", "actions": actions}


@app.post("/api/entries/batch")
def create_batch_entries(items: list[BatchEntryInput], db: Session = Depends(get_db)):
    if not items:
        raise HTTPException(status_code=400, detail="Batch is empty")
    created = []
    try:
        for item in items[:25]:
            parsed = item.model_dump()
            entry = LedgerEntry(
                customer_name=item.customer_name,
                item_description=item.item_description,
                total_amount=item.total_amount,
                paid_amount=item.paid_amount if item.type == "credit" else item.total_amount,
                due_amount=max(0.0, item.total_amount - item.paid_amount) if item.type == "credit" else 0.0,
                entry_type=item.type,
                payment_mode=item.payment_mode,
                hsn_code=item.hsn_code,
                gst_rate=item.gst_rate,
                raw_voice_text=item.raw_text or f"{item.customer_name}: {item.item_description}",
                is_settled=(item.type != "credit" or item.total_amount <= item.paid_amount),
            )
            db.add(entry)
            db.flush()
            upsert_customer(db, entry.customer_name, entry.total_amount, entry.paid_amount, entry.entry_type)
            record_agent_logs(db, parsed)
            created.append(entry)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {
        "saved": len(created),
        "entries": [serialize_entry(e) for e in created],
        "dashboard": get_dashboard_data(db),
    }


@app.get("/api/entries")
def get_entries(
    limit: int = Query(100, ge=1, le=200),
    customer: Optional[str] = Query(None, max_length=100),
    db: Session = Depends(get_db),
):
    query = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at))
    if customer:
        escaped = customer.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.filter(func.lower(LedgerEntry.customer_name).contains(escaped, escape="\\"))
    return [serialize_entry(e) for e in query.limit(limit).all()]


@app.delete("/api/entries/{entry_id}")
def delete_entry(entry_id: int, db: Session = Depends(get_db)):
    entry = db.query(LedgerEntry).filter(LedgerEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    cname = entry.customer_name
    try:
        db.delete(entry)
        db.flush()
        recompute_customer_totals(db, cname)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"deleted": True, "id": entry_id}


@app.get("/api/customers")
def get_customers(db: Session = Depends(get_db)):
    settings = get_or_create_settings(db)
    customers = db.query(Customer).order_by(desc(Customer.total_due)).all()
    out = []
    for c in customers:
        rem = generate_escalated_reminder(c, settings.upi_vpa, settings.shop_name)
        bandit_plan = recommend_udhaar_action(db, c) if float(c.total_due or 0) > 0 else None
        out.append(
            {
                "id": c.id,
                "name": c.name,
                "phone": c.phone,
                "total_credit": c.total_credit,
                "total_paid": c.total_paid,
                "total_due": c.total_due,
                "reminder_count": c.reminder_count,
                "days_overdue": max(0, (utcnow() - (c.last_transaction or utcnow())).days),
                "last_transaction": c.last_transaction.isoformat() if c.last_transaction else None,
                "upi_uri": rem["upi_uri"],
                "whatsapp_url": rem["whatsapp_url"],
                "tone": rem["tier"],
                "bandit": bandit_plan,
            }
        )
    return out


@app.post("/api/customers/{customer_id}/settle")
def settle_customer(customer_id: int, db: Session = Depends(get_db)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    due = customer.total_due
    if due <= 0:
        return {"settled": True, "amount": 0, "customer": customer.name}

    try:
        payment_entry = LedgerEntry(
            customer_name=customer.name,
            item_description="Full Udhaar Settlement",
            total_amount=due,
            paid_amount=due,
            due_amount=0.0,
            entry_type="payment",
            payment_mode="upi",
            hsn_code="9971",
            gst_rate=0.0,
            raw_voice_text=f"{customer.name} ne {int(due)} rupay wapas kiye",
            is_settled=True,
        )
        # Mark all open ledger rows for this customer as settled
        open_rows = (
            db.query(LedgerEntry)
            .filter(func.lower(LedgerEntry.customer_name) == customer.name.lower(), LedgerEntry.is_settled.is_(False))
            .all()
        )
        for row in open_rows:
            row.is_settled = True
            row.due_amount = 0.0

        # Resolve pending Udhaar Collector approvals for this customer
        pending_logs = (
            db.query(AgentActionLog)
            .filter(
                AgentActionLog.status == "awaiting_approval",
                func.lower(AgentActionLog.target_customer) == customer.name.lower(),
            )
            .all()
        )
        for plog in pending_logs:
            plog.status = "completed"
            plog.requires_approval = False

        customer.total_paid += due
        customer.total_due = 0.0
        customer.last_transaction = utcnow()
        best_strategy = record_collection_outcome(db, customer, response="paid")

        db.add(payment_entry)
        db.add(
            AgentActionLog(
                agent_name="Udhaar Collector",
                action_title=f"Settled ₹{int(due):,} from {customer.name}",
                summary=f"Ledger marked paid, PayScore recalculated & Thompson Bandit updated ({best_strategy['channel']}/{best_strategy['tone']}).",
                status="completed",
                amount_inr=due,
                latency_ms=7,
                requires_approval=False,
                target_customer=customer.name,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"settled": True, "amount": due, "customer": customer.name, "bandit_strategy": best_strategy}


@app.post("/api/customers/{customer_id}/remind")
def remind_customer(customer_id: int, db: Session = Depends(get_db)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    if customer.total_due <= 0:
        raise HTTPException(status_code=400, detail="No pending udhaar to remind")

    settings = get_or_create_settings(db)
    rem = generate_escalated_reminder(customer, settings.upi_vpa, settings.shop_name)
    bandit_rec = recommend_udhaar_action(db, customer)

    try:
        customer.reminder_count += 1
        db.add(
            AgentActionLog(
                agent_name="Udhaar Collector",
                action_title=f"{rem['tier']} reminder ready for {customer.name}",
                summary=f"[{bandit_rec['channel']} · {bandit_rec['timing']} · p={bandit_rec['confidence']}] {rem['whatsapp_message']}",
                status="completed",
                amount_inr=customer.total_due,
                latency_ms=10,
                requires_approval=False,
                target_customer=customer.name,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return {
        "reminded": True,
        "customer": customer.name,
        "whatsapp_message": rem["whatsapp_message"],
        "whatsapp_url": rem["whatsapp_url"],
        "upi_uri": rem["upi_uri"],
        "tone": rem["tier"],
        "bandit_strategy": bandit_rec,
    }


@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)):
    return get_dashboard_data(db)


@app.get("/api/briefing")
def morning_briefing(db: Session = Depends(get_db)):
    stats = get_dashboard_data(db)
    return build_morning_briefing(db, stats)


@app.get("/api/gst")
def gst_report(db: Session = Depends(get_db)):
    tax_expr = (LedgerEntry.total_amount * func.coalesce(LedgerEntry.gst_rate, 0.0)) / 100.0
    agg = db.query(
        func.coalesce(func.sum(case((LedgerEntry.entry_type.in_(["sale", "credit", "invoice"]), tax_expr), else_=0.0)), 0.0),
        func.coalesce(func.sum(case((LedgerEntry.entry_type == "expense", tax_expr), else_=0.0)), 0.0),
        func.count(LedgerEntry.id),
    ).one()
    output_gst = float(agg[0] or 0.0)
    input_itc = float(agg[1] or 0.0)
    total_count = int(agg[2] or 0)

    entries = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at)).limit(50).all()
    rows = []
    for e in entries:
        is_taxable_txn = e.entry_type in ("sale", "credit", "invoice", "expense")
        tax = round((e.total_amount * (e.gst_rate or 0.0)) / 100.0, 2) if is_taxable_txn else 0.0
        rows.append(
            {
                "id": e.id,
                "customer_name": e.customer_name,
                "item": e.item_description,
                "type": e.entry_type,
                "amount": e.total_amount,
                "hsn_code": e.hsn_code,
                "gst_rate": e.gst_rate if is_taxable_txn else 0.0,
                "tax_amount": tax,
            }
        )

    return {
        "output_gst": round(output_gst, 2),
        "input_itc": round(input_itc, 2),
        "net_payable": round(max(0.0, output_gst - input_itc), 2),
        "estimated_ca_savings": 34000,
        "filing_period": utcnow().strftime("%B %Y"),
        "total_count": total_count,
        "transactions": rows,
    }


@app.get("/api/invoices/{entry_id}")
def get_gst_invoice(entry_id: int, db: Session = Depends(get_db)):
    entry = db.query(LedgerEntry).filter(LedgerEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    if entry.entry_type in ("expense", "payment"):
        raise HTTPException(status_code=400, detail="Invoices apply only to sales, invoices, or credit orders")

    settings = get_or_create_settings(db)
    rate = float(entry.gst_rate or 0.0)
    taxable = round(entry.total_amount / (1 + rate / 100.0), 2) if rate > 0 else entry.total_amount
    gst_total = round(entry.total_amount - taxable, 2)
    cgst = round(gst_total / 2.0, 2)
    sgst = round(gst_total - cgst, 2)
    upi_uri = build_upi_uri(settings.upi_vpa, settings.shop_name, entry.due_amount or entry.total_amount, f"Invoice VK-{entry.id:04d}")

    return {
        "invoice_number": f"VK-{entry.created_at.strftime('%Y')}-{entry.id:05d}",
        "shop_name": settings.shop_name,
        "shop_gstin": settings.gstin or "Unregistered Composition / Micro SMB",
        "shop_upi": settings.upi_vpa,
        "customer_name": entry.customer_name,
        "item_description": entry.item_description,
        "hsn_code": entry.hsn_code,
        "gst_rate": rate,
        "taxable_value": taxable,
        "cgst": cgst,
        "sgst": sgst,
        "total_amount": entry.total_amount,
        "paid_amount": entry.paid_amount,
        "due_amount": entry.due_amount,
        "payment_mode": entry.payment_mode,
        "created_at": entry.created_at.isoformat(),
        "upi_uri": upi_uri,
    }


@app.get("/api/forecast")
def cashflow_forecast(db: Session = Depends(get_db)):
    stats = get_dashboard_data(db)
    return compute_real_forecast(db, stats)


@app.get("/api/settings")
def get_settings_api(db: Session = Depends(get_db)):
    s = get_or_create_settings(db)
    db.commit()
    return {"shop_name": s.shop_name, "upi_vpa": s.upi_vpa, "gstin": s.gstin}


@app.put("/api/settings")
def update_settings_api(body: SettingsUpdate, db: Session = Depends(get_db)):
    s = get_or_create_settings(db)
    s.shop_name = body.shop_name.strip()
    s.upi_vpa = body.upi_vpa.strip()
    s.gstin = body.gstin.strip().upper()
    s.updated_at = utcnow()
    db.commit()
    return {"updated": True, "shop_name": s.shop_name, "upi_vpa": s.upi_vpa, "gstin": s.gstin}


def _serialize_agent_profile(profile: AgentProfile, runs_count: int = 0, avg_latency_ms: int = 10) -> dict:
    return {
        "id": profile.id,
        "slug": profile.slug,
        "name": profile.name,
        "role": profile.role,
        "reports_to": profile.reports_to,
        "goal": profile.goal,
        "adapter_type": profile.adapter_type,
        "budget_cap": profile.budget_label,
        "status": profile.status,
        "monthly_budget_units": profile.monthly_budget_units,
        "units_used": profile.units_used,
        "runs_count": runs_count,
        "avg_latency_ms": avg_latency_ms,
        "last_heartbeat_at": profile.last_heartbeat_at.isoformat() if profile.last_heartbeat_at else None,
    }


def _serialize_agent_log(l: AgentActionLog) -> dict:
    return {
        "id": l.id,
        "agent_name": l.agent_name,
        "action_title": l.action_title,
        "summary": l.summary,
        "status": l.status,
        "amount_inr": l.amount_inr,
        "latency_ms": l.latency_ms,
        "requires_approval": l.requires_approval,
        "target_customer": l.target_customer,
        "created_at": l.created_at.isoformat(),
    }


@app.get("/api/agents")
def get_agent_logs(
    agent_name: Optional[str] = Query(None, max_length=80),
    status: Optional[str] = Query(None, max_length=40),
    db: Session = Depends(get_db),
):
    profiles = ensure_agent_profiles(db, reset=False)
    db.commit()

    telemetry_rows = (
        db.query(
            AgentActionLog.agent_name,
            func.count(AgentActionLog.id),
            func.coalesce(func.avg(AgentActionLog.latency_ms), 10.0),
        )
        .group_by(AgentActionLog.agent_name)
        .all()
    )
    telemetry = {r[0]: (int(r[1] or 0), int(round(float(r[2] or 10.0)))) for r in telemetry_rows}

    logs_q = db.query(AgentActionLog)
    if agent_name:
        logs_q = logs_q.filter(AgentActionLog.agent_name == agent_name)
    if status:
        logs_q = logs_q.filter(AgentActionLog.status == status)
    logs = logs_q.order_by(desc(AgentActionLog.created_at)).limit(35).all()

    return {
        "company_goal": COMPANY_GOAL,
        "roster": [
            _serialize_agent_profile(
                p,
                runs_count=telemetry.get(p.name, (0, 10))[0],
                avg_latency_ms=telemetry.get(p.name, (0, 10))[1],
            )
            for p in profiles
        ],
        "logs": [_serialize_agent_log(l) for l in logs],
    }


@app.post("/api/agents/roster/{slug}/toggle")
def toggle_agent_status(slug: str, body: Optional[AgentToggleInput] = None, db: Session = Depends(get_db)):
    ensure_agent_profiles(db, reset=False)
    profile = db.query(AgentProfile).filter(AgentProfile.slug == slug).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Agent profile not found")

    target = body.status if body and body.status else ("paused" if profile.status == "active" else "active")
    if target == "active" and profile.units_used >= profile.monthly_budget_units:
        raise HTTPException(
            status_code=409,
            detail=f"{profile.name} reached its budget cap ({profile.units_used}/{profile.monthly_budget_units}). Increase or reset budget first.",
        )

    profile.status = target
    profile.last_heartbeat_at = utcnow()
    log = AgentActionLog(
        agent_name=profile.name,
        action_title=f"Governance: Agent {target.upper()} by owner",
        summary=f"Status switched to {target} ({profile.units_used}/{profile.monthly_budget_units} units used).",
        status="completed",
        amount_inr=0.0,
        latency_ms=3,
        requires_approval=False,
    )
    db.add(log)
    db.commit()
    db.refresh(profile)
    db.refresh(log)
    return {"agent": _serialize_agent_profile(profile), "log": _serialize_agent_log(log)}


@app.put("/api/agents/roster/{slug}/budget")
def update_agent_budget(slug: str, body: AgentBudgetUpdate, db: Session = Depends(get_db)):
    ensure_agent_profiles(db, reset=False)
    profile = db.query(AgentProfile).filter(AgentProfile.slug == slug).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Agent profile not found")

    profile.monthly_budget_units = body.monthly_budget_units
    if body.reset_usage:
        profile.units_used = 0
    if profile.status == "budget_exceeded" and profile.units_used < profile.monthly_budget_units:
        profile.status = "active"

    log = AgentActionLog(
        agent_name=profile.name,
        action_title=f"Updated budget cap to {profile.monthly_budget_units} units",
        summary=f"Current utilization: {profile.units_used}/{profile.monthly_budget_units} units.",
        status="completed",
        amount_inr=0.0,
        latency_ms=4,
        requires_approval=False,
    )
    db.add(log)
    db.commit()
    db.refresh(profile)
    db.refresh(log)
    return {"agent": _serialize_agent_profile(profile), "log": _serialize_agent_log(log)}


@app.post("/api/agents/roster/{slug}/heartbeat")
def trigger_agent_heartbeat(slug: str, db: Session = Depends(get_db)):
    """Paperclip-style on-demand agent heartbeat execution with budget enforcement."""
    ensure_agent_profiles(db, reset=False)
    profile = db.query(AgentProfile).filter(AgentProfile.slug == slug).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Agent profile not found")
    if profile.status == "paused":
        raise HTTPException(status_code=409, detail=f"{profile.name} is paused. Resume agent before running heartbeat.")
    if profile.units_used >= profile.monthly_budget_units:
        profile.status = "budget_exceeded"
        db.commit()
        raise HTTPException(
            status_code=409,
            detail=f"{profile.name} hit budget hard-stop ({profile.units_used}/{profile.monthly_budget_units}).",
        )

    now = utcnow()
    profile.units_used += 1
    profile.last_heartbeat_at = now
    if profile.units_used >= profile.monthly_budget_units:
        profile.status = "budget_exceeded"

    if slug == "udhaar-collector":
        top_debtor = db.query(Customer).filter(Customer.total_due > 0).order_by(desc(Customer.total_due)).first()
        if top_debtor:
            bandit_plan = recommend_udhaar_action(db, top_debtor)
            already_pending = (
                db.query(AgentActionLog)
                .filter(
                    AgentActionLog.agent_name == profile.name,
                    AgentActionLog.status == "awaiting_approval",
                    AgentActionLog.target_customer == top_debtor.name,
                )
                .first()
            )
            if already_pending:
                log = AgentActionLog(
                    agent_name=profile.name,
                    action_title=f"Heartbeat checked {top_debtor.name} ({bandit_plan['channel']} · {bandit_plan['timing']})",
                    summary=f"₹{int(top_debtor.total_due):,} awaiting approval · Thompson Bandit p={bandit_plan['confidence']}.",
                    status="completed",
                    amount_inr=top_debtor.total_due,
                    latency_ms=7,
                    requires_approval=False,
                    target_customer=top_debtor.name,
                )
            else:
                log = AgentActionLog(
                    agent_name=profile.name,
                    action_title=f"Heartbeat drafted reminder for {top_debtor.name}",
                    summary=f"Pending ₹{int(top_debtor.total_due):,} • Bandit suggests {bandit_plan['channel']} ({bandit_plan['tone']}, {bandit_plan['timing']}).",
                    status="awaiting_approval",
                    amount_inr=top_debtor.total_due,
                    latency_ms=11,
                    requires_approval=True,
                    target_customer=top_debtor.name,
                )
        else:
            log = AgentActionLog(
                agent_name=profile.name,
                action_title="Heartbeat scan: Zero overdue udhaar balances",
                summary="All customer accounts settled.",
                status="completed",
                amount_inr=0.0,
                latency_ms=5,
                requires_approval=False,
            )
    elif slug == "gst-autopilot":
        report = gst_report(db)
        log = AgentActionLog(
            agent_name=profile.name,
            action_title=f"Heartbeat verified GSTR-3B ({report['filing_period']})",
            summary=f"Output ₹{int(report['output_gst']):,} • ITC ₹{int(report['input_itc']):,} • Net ₹{int(report['net_payable']):,}.",
            status="completed",
            amount_inr=report["net_payable"],
            latency_ms=9,
            requires_approval=False,
        )
    elif slug == "cashflow-forecaster":
        fc = cashflow_forecast(db)
        warnings = fc.get("crunch_warnings") or []
        summary = warnings[0] if warnings else f"PayScore {fc['payscore']['score']}/100 • No 30-day cash crunch detected."
        log = AgentActionLog(
            agent_name=profile.name,
            action_title="Heartbeat updated 30-day festival liquidity model",
            summary=summary,
            status="completed",
            amount_inr=float(fc["payscore"].get("eligible_loan_inr", 0)),
            latency_ms=14,
            requires_approval=False,
        )
    elif slug == "muneem-watchdog":
        recent_entries = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at)).limit(200).all()
        all_customers = db.query(Customer).all()
        anomalies = detect_ledger_anomalies(recent_entries, all_customers)
        log = AgentActionLog(
            agent_name=profile.name,
            action_title=f"Heartbeat completed Z-score & anomaly sweep ({len(anomalies)} alerts)",
            summary=anomalies[0]["detail"] if anomalies else "Zero abnormal amount spikes or odd-hour anomalies found.",
            status="completed",
            amount_inr=float(anomalies[0].get("amount", 0.0)) if anomalies else 0.0,
            latency_ms=8,
            requires_approval=False,
        )
    else:
        stats = get_dashboard_data(db)
        snap = telemetry.snapshot()
        kb_total = snap["knowledge_base"]["total_records"]
        log = AgentActionLog(
            agent_name=profile.name,
            action_title=f"Heartbeat synced {kb_total:,}-record Indic KB & CFO pulse",
            summary=f"Sales ₹{int(stats['total_sales_today']):,} • Udhaar ₹{int(stats['total_outstanding']):,} • Avg turn {snap['avg_turn_latency_ms']}ms.",
            status="completed",
            amount_inr=stats["total_sales_today"],
            latency_ms=6,
            requires_approval=False,
        )

    db.add(log)
    db.commit()
    db.refresh(profile)
    db.refresh(log)
    return {
        "triggered": True,
        "agent": _serialize_agent_profile(profile),
        "log": _serialize_agent_log(log),
    }


@app.post("/api/agents/{log_id}/approve")
def approve_agent_action(log_id: int, db: Session = Depends(get_db)):
    log = db.query(AgentActionLog).filter(AgentActionLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Agent action not found")
    if log.status != "awaiting_approval":
        return {"approved": True, "id": log.id, "status": log.status, "already_processed": True}

    settings = get_or_create_settings(db)
    whatsapp_url = None
    try:
        log.status = "completed"
        log.requires_approval = False
        if not log.action_title.startswith("Approved"):
            log.action_title = f"Approved & Sent: {log.action_title}"
        if log.target_customer:
            c = db.query(Customer).filter(func.lower(Customer.name) == log.target_customer.lower()).first()
            if c:
                c.reminder_count += 1
                if c.total_due > 0:
                    whatsapp_url = generate_escalated_reminder(c, settings.upi_vpa, settings.shop_name)["whatsapp_url"]
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"approved": True, "id": log.id, "status": log.status, "whatsapp_url": whatsapp_url}


@app.post("/api/agents/{log_id}/reject")
def reject_agent_action(log_id: int, db: Session = Depends(get_db)):
    log = db.query(AgentActionLog).filter(AgentActionLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Agent action not found")
    if log.status != "awaiting_approval":
        return {"rejected": True, "id": log.id, "status": log.status}

    log.status = "rejected"
    log.requires_approval = False
    db.commit()
    return {"rejected": True, "id": log.id, "status": log.status}


@app.get("/api/telemetry")
def get_telemetry():
    """Real-time runtime metrics, latency tracking, 30K KB stats, and multi-provider matrix."""
    return telemetry.snapshot()


@app.get("/api/enterprise/stats")
async def get_enterprise_overview():
    """Unified telemetry, APMC Mandi rates, Kirana FEFO alerts, and FX pulse."""
    fx = await fetch_live_fx_inr()
    pulse = get_mandi_and_inventory_pulse()
    return {
        "kb_stats": massive_kb.get_stats(),
        "mandi_rates": pulse["mandi_rates"],
        "sku_alerts": pulse["sku_alerts"],
        "fx": fx,
        "providers": get_provider_matrix(),
    }


@app.get("/api/enterprise/search")
def search_enterprise_knowledge(
    q: str = Query(..., min_length=1, max_length=120),
    limit: int = Query(15, ge=1, le=30),
):
    """Sub-millisecond search across 30,433 Indic enterprise records + GST HSN catalog."""
    return search_enterprise_kb(q, limit=limit)


@app.get("/api/enterprise/anomalies")
def get_enterprise_anomalies(db: Session = Depends(get_db)):
    """Run statistical Z-score spike, odd-hour, and round-amount audit checks."""
    entries = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at)).limit(250).all()
    customers = db.query(Customer).all()
    alerts = detect_ledger_anomalies(entries, customers)
    return {"count": len(alerts), "alerts": alerts}


@app.get("/api/enterprise/bandit")
def get_bandit_recommendations(db: Session = Depends(get_db)):
    """Return Thompson Sampling optimal collection strategies for all overdue debtors."""
    debtors = db.query(Customer).filter(Customer.total_due > 0).order_by(desc(Customer.total_due)).all()
    return {"debtors": [recommend_udhaar_action(db, c) for c in debtors]}


@app.get("/api/enterprise/schemes")
def get_government_schemes():
    """Return official Indian MSME financial schemes (MUDRA, PMEGP, CGTMSE, Stand-Up India)."""
    return SCHEMES_DATA


@app.get("/api/enterprise/hsn")
def search_gst_hsn(q: str = Query("", max_length=80), limit: int = Query(12, ge=1, le=50)):
    """Search Indian GST HSN and SAC code registry."""
    return {"matches": lookup_hsn_catalog(q, limit=limit)}


@app.get("/api/enterprise/ifsc/{ifsc}")
async def check_ifsc_branch(ifsc: str):
    """Verify Indian bank IFSC branch & UPI/IMPS status via Razorpay Open IFSC API."""
    return await verify_ifsc_live(ifsc)


@app.get("/api/enterprise/fx")
async def get_fx_rates():
    """Return cached live USD/EUR/SGD-to-INR exchange rates."""
    return await fetch_live_fx_inr()


@app.post("/api/demo/reset")
def reset_demo(db: Session = Depends(get_db)):
    try:
        seed_initial_data(db, force=True)
    except Exception:
        db.rollback()
        raise
    return {"reset": True, "dashboard": get_dashboard_data(db)}


# ── Concurrent Computer-Use Agent Runtime Routes ────────────────────
try:
    from agent_runtime_routes import router as agent_runtime_router

    app.include_router(agent_runtime_router)
except Exception as _runtime_err:
    print(f"agent_runtime routes skipped: {_runtime_err}")

# ── WebSocket for Real-Time Voice ────────────────────────────────────
@app.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket):
    await websocket.accept()

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
                if not isinstance(message, dict):
                    raise ValueError("Payload must be a JSON object")
            except Exception:
                await websocket.send_json({"type": "error", "detail": "Invalid JSON frame"})
                continue

            msg_type = message.get("type")
            if msg_type == "voice_input":
                raw_text = message.get("text")
                if not isinstance(raw_text, str) or not raw_text.strip() or len(raw_text) > 2000:
                    await websocket.send_json({"type": "error", "detail": "Text must be 1..2000 characters"})
                    continue
                language = message.get("language")
                if language not in ("hi-IN", "en-IN"):
                    language = "hi-IN"
                persona_id = str(message.get("persona_id") or "Riya")[:32]

                await websocket.send_json({"type": "status", "status": "processing", "text": raw_text.strip()})
                db = SessionLocal()
                try:
                    result = await execute_voice_command(raw_text.strip(), language, db, persona_id=persona_id)
                except Exception as exc:
                    await websocket.send_json({"type": "error", "detail": str(exc)})
                    continue
                finally:
                    db.close()

                await websocket.send_json({"type": "entities", "parsed": result["parsed"]})
                if result["type"] == "batch_preview":
                    await websocket.send_json(
                        {
                            "type": "batch_preview",
                            "actions": result["actions"],
                            "response": result["response"],
                            "stats": result["stats"],
                        }
                    )
                elif result["type"] in ("query", "remind", "clarification"):
                    await websocket.send_json(
                        {
                            "type": "query_result",
                            "domain": result.get("domain"),
                            "response": result["response"],
                            "stats": result["stats"],
                        }
                    )
                else:
                    await websocket.send_json(
                        {
                            "type": "entry_created",
                            "entry": result["entry"],
                            "warnings": result.get("warnings", []),
                            "response": result["response"],
                            "stats": result["stats"],
                        }
                    )
            elif msg_type == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        print(f"WebSocket error: {exc}")
