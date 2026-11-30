"""Database models, SQLite WAL configuration, and session management for VoiceKhata AI CFO."""

import os
from datetime import datetime, timezone
from sqlalchemy import (
    create_engine,
    event,
    text,
    Index,
    Column,
    Integer,
    String,
    Float,
    DateTime,
    Boolean,
)
from sqlalchemy.orm import declarative_base, sessionmaker


def utcnow() -> datetime:
    """Return timezone-naive UTC datetime without deprecated datetime.utcnow()."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./voicekhata.db")

connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False, "timeout": 30}
    if DATABASE_URL.startswith("sqlite:///"):
        raw_path = DATABASE_URL.replace("sqlite:///", "", 1).split("?", 1)[0]
        if raw_path and raw_path != ":memory:":
            parent = os.path.dirname(raw_path)
            if parent and parent != ".":
                os.makedirs(parent, exist_ok=True)

engine = create_engine(DATABASE_URL, connect_args=connect_args)

if DATABASE_URL.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_conn, _connection_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA temp_store=MEMORY;")
        cursor.execute("PRAGMA cache_size=-8000;")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class LedgerEntry(Base):
    """A single khata / business ledger entry — credit, sale, payment, expense, invoice, or refund."""

    __tablename__ = "ledger_entries"
    __table_args__ = (
        Index("ix_ledger_dup_lookup", "customer_name", "entry_type", "total_amount", "created_at"),
        Index("ix_ledger_type_created", "entry_type", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    customer_name = Column(String, index=True, nullable=False)
    item_description = Column(String, default="")
    total_amount = Column(Float, nullable=False)
    paid_amount = Column(Float, default=0.0)
    due_amount = Column(Float, default=0.0)
    entry_type = Column(String, index=True, default="credit")  # credit | payment | sale | expense | invoice | refund
    payment_mode = Column(String, default="cash")  # cash | upi | credit
    hsn_code = Column(String, default="2106")
    gst_rate = Column(Float, default=5.0)
    raw_voice_text = Column(String, default="")
    language_detected = Column(String, default="hi-IN")
    created_at = Column(DateTime, index=True, default=utcnow)
    is_settled = Column(Boolean, index=True, default=False)


class Customer(Base):
    """Customer & Udhaar balance tracker."""

    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, default="")
    total_credit = Column(Float, default=0.0)
    total_paid = Column(Float, default=0.0)
    total_due = Column(Float, index=True, default=0.0)
    reminder_count = Column(Integer, default=0)
    last_transaction = Column(DateTime, default=utcnow)
    created_at = Column(DateTime, default=utcnow)


class AgentProfile(Base):
    """Paperclip-style persistent AI employee roster, org hierarchy, budget & heartbeat state."""

    __tablename__ = "agent_profiles"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    slug = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, unique=True, index=True, nullable=False)
    role = Column(String, nullable=False)
    reports_to = Column(String, default="Owner (CFO)")
    goal = Column(String, default="")
    adapter_type = Column(String, default="local_nlu")
    budget_label = Column(String, default="Auto-Run")
    status = Column(String, index=True, default="active")  # active | paused | budget_exceeded
    monthly_budget_units = Column(Integer, default=250)
    units_used = Column(Integer, default=0)
    last_heartbeat_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow)


class AgentActionLog(Base):
    """Paperclip-style audit & governance log for specialist AI agents."""

    __tablename__ = "agent_action_logs"
    __table_args__ = (
        Index("ix_agent_status_created", "status", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    agent_name = Column(String, index=True, nullable=False)
    action_title = Column(String, nullable=False)
    summary = Column(String, default="")
    status = Column(String, index=True, default="completed")  # running | awaiting_approval | completed | rejected
    amount_inr = Column(Float, default=0.0)
    latency_ms = Column(Integer, default=12)
    requires_approval = Column(Boolean, default=False)
    target_customer = Column(String, default="")
    created_at = Column(DateTime, index=True, default=utcnow)


class StoreSettings(Base):
    """Merchant configuration for NPCI UPI links and GST invoices."""

    __tablename__ = "store_settings"

    id = Column(Integer, primary_key=True, default=1)
    shop_name = Column(String, default=os.getenv("MERCHANT_SHOP_NAME", "Sunita Kirana & Textiles"))
    upi_vpa = Column(String, default=os.getenv("MERCHANT_UPI_VPA", "voicekhata@upi"))
    gstin = Column(String, default=os.getenv("MERCHANT_GSTIN", ""))
    updated_at = Column(DateTime, default=utcnow)


class KeyValueState(Base):
    """Persistent JSON state store for ML bandit weights and caches."""

    __tablename__ = "kv_state"

    key = Column(String, primary_key=True)
    value_json = Column(String, nullable=False)
    updated_at = Column(DateTime, default=utcnow)


def init_db():
    """Create all database tables and backfill missing indexes on existing SQLite files."""
    Base.metadata.create_all(bind=engine)
    if DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            for ddl in (
                "CREATE INDEX IF NOT EXISTS ix_ledger_entries_entry_type ON ledger_entries (entry_type)",
                "CREATE INDEX IF NOT EXISTS ix_ledger_entries_created_at ON ledger_entries (created_at)",
                "CREATE INDEX IF NOT EXISTS ix_ledger_entries_is_settled ON ledger_entries (is_settled)",
                "CREATE INDEX IF NOT EXISTS ix_ledger_dup_lookup ON ledger_entries (customer_name, entry_type, total_amount, created_at)",
                "CREATE INDEX IF NOT EXISTS ix_ledger_type_created ON ledger_entries (entry_type, created_at)",
                "CREATE INDEX IF NOT EXISTS ix_customers_total_due ON customers (total_due)",
                "CREATE INDEX IF NOT EXISTS ix_agent_action_logs_status ON agent_action_logs (status)",
                "CREATE INDEX IF NOT EXISTS ix_agent_action_logs_created_at ON agent_action_logs (created_at)",
                "CREATE INDEX IF NOT EXISTS ix_agent_status_created ON agent_action_logs (status, created_at)",
                "CREATE INDEX IF NOT EXISTS ix_agent_profiles_slug ON agent_profiles (slug)",
                "CREATE INDEX IF NOT EXISTS ix_agent_profiles_status ON agent_profiles (status)",
            ):
                conn.execute(text(ddl))


def get_db():
    """Yield a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
