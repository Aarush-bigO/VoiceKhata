"""Model Context Protocol (MCP) JSON-RPC 2.0 Server & Agent Discovery Router.

Exposes VoiceKhata's live Ledger, 30,433-record Indic KB, Z-Score Anomaly Audit,
Thompson Sampling Udhaar Bandit, HSN Catalog, and Razorpay IFSC Verification to external agents.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import desc
from sqlalchemy.orm import Session

from database import Customer, LedgerEntry, get_db
from intelligence import (
    detect_ledger_anomalies,
    fetch_live_fx_inr,
    get_mandi_and_inventory_pulse,
    lookup_hsn_catalog,
    recommend_udhaar_action,
    search_enterprise_kb,
    telemetry,
    verify_ifsc_live,
)
from massive_db import db as massive_kb

mcp_router = APIRouter()

MCP_TOOLS: list[dict[str, Any]] = [
    {
        "name": "get_khata_summary",
        "description": "Retrieve live ledger summary, overdue customers, and total balances.",
        "inputSchema": {"type": "object", "properties": {}, "required": []},
    },
    {
        "name": "search_indic_kb",
        "description": "Search 30,433+ Indian Kirana SKUs, APMC Mandi rates, UPI dispute codes, cyber scams, and HSN rules in under 2ms.",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"type": "string"}, "limit": {"type": "integer"}},
            "required": ["query"],
        },
    },
    {
        "name": "audit_ledger_anomalies",
        "description": "Run statistical Z-score spike, odd-hour, round-amount, and credit-concentration fraud checks.",
        "inputSchema": {"type": "object", "properties": {}, "required": []},
    },
    {
        "name": "recommend_udhaar_bandit",
        "description": "Recommend optimal WhatsApp/SMS/Voice reminder tone and timing via Thompson Sampling Beta bandit.",
        "inputSchema": {"type": "object", "properties": {}, "required": []},
    },
    {
        "name": "lookup_gst_hsn",
        "description": "Look up GST HSN/SAC tax rate and item classification.",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"type": "string"}},
            "required": ["query"],
        },
    },
    {
        "name": "verify_ifsc_bank",
        "description": "Verify an Indian bank branch & UPI/IMPS status from its 11-character IFSC code.",
        "inputSchema": {
            "type": "object",
            "properties": {"ifsc": {"type": "string"}},
            "required": ["ifsc"],
        },
    },
    {
        "name": "get_mandi_and_fx",
        "description": "Get APMC wholesale mandi commodity prices, Kirana SKU stock pulse, and live USD/SGD/EUR-INR FX rates.",
        "inputSchema": {"type": "object", "properties": {}, "required": []},
    },
]


@mcp_router.get("/.well-known/mcp/server-card.json")
def mcp_server_card():
    return {
        "name": "VoiceKhata Enterprise MCP",
        "version": "2.0.0",
        "protocolVersion": "2024-11-05",
        "endpoint": "/api/mcp",
        "capabilities": {"tools": True},
        "tools_count": len(MCP_TOOLS),
        "knowledge_base_records": massive_kb.total_count(),
    }


@mcp_router.get("/.well-known/agent-skills/index.json")
def agent_skills_index():
    return {
        "service": "VoiceKhata",
        "skills": [
            {"id": "indic-voice-ledger", "description": "Hinglish/Devanagari voice & bill bookkeeping"},
            {"id": "thompson-udhaar-collector", "description": "Multi-armed bandit debt collection optimizer"},
            {"id": "zscore-fraud-watchdog", "description": "Statistical ledger anomaly & duplicate guard"},
            {"id": "indic-30k-kb", "description": "30,433-record Kirana SKU, Mandi & UPI code index"},
        ],
    }


@mcp_router.post("/api/mcp")
async def mcp_jsonrpc_handler(request: Request, db: Session = Depends(get_db)):
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}},
        )

    req_id = body.get("id")
    method = body.get("method")
    params = body.get("params") or {}
    telemetry.mcp_calls += 1

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "VoiceKhata Enterprise MCP", "version": "2.0.0"},
            },
        }

    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": MCP_TOOLS}}

    if method == "tools/call":
        name = params.get("name", "")
        args = params.get("arguments") or {}

        if name == "get_khata_summary":
            entries = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at)).limit(25).all()
            debtors = db.query(Customer).filter(Customer.total_due > 0).order_by(desc(Customer.total_due)).all()
            payload: Any = {
                "recent_entries": len(entries),
                "total_outstanding_inr": round(sum(float(c.total_due or 0) for c in debtors), 2),
                "top_debtors": [{"name": c.name, "due": c.total_due} for c in debtors[:5]],
            }
        elif name == "search_indic_kb":
            payload = search_enterprise_kb(str(args.get("query", "")), limit=int(args.get("limit", 10)))
        elif name == "audit_ledger_anomalies":
            entries = db.query(LedgerEntry).order_by(desc(LedgerEntry.created_at)).limit(200).all()
            customers = db.query(Customer).all()
            payload = {"anomalies": detect_ledger_anomalies(entries, customers)}
        elif name == "recommend_udhaar_bandit":
            debtors = db.query(Customer).filter(Customer.total_due > 0).order_by(desc(Customer.total_due)).all()
            payload = {"recommendations": [recommend_udhaar_action(db, c) for c in debtors]}
        elif name == "lookup_gst_hsn":
            payload = {"matches": lookup_hsn_catalog(str(args.get("query", "")), limit=10)}
        elif name == "verify_ifsc_bank":
            payload = await verify_ifsc_live(str(args.get("ifsc", "")))
        elif name == "get_mandi_and_fx":
            fx = await fetch_live_fx_inr()
            pulse = get_mandi_and_inventory_pulse()
            payload = {"fx": fx, **pulse}
        else:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32601, "message": f"Tool {name} not found"},
            }

        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {"content": [{"type": "text", "text": json.dumps(payload, default=str)}]},
        }

    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": "Method not found"},
    }
