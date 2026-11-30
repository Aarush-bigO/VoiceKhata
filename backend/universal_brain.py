"""Universal Zero-Key Prompt & World-Knowledge Engine for VoiceKhata Avatars.

Powers open-ended answers for ALL 5 3D avatars (Riya, Chetana, Kabir, Meera, Kalpana)
on any prompt: arithmetic & financial formulas, GST add/extract, live FX & unit
conversions, IST date/time, multi-language greetings, persona identity, WhatsApp/invoice
drafting, curated business concepts, optional Cloud LLM (Groq/Gemini/OpenAI), and
cached live DuckDuckGo + Wikipedia world knowledge lookup (zero secrets required).
"""

from __future__ import annotations

import ast
import math
import operator
import os
import re
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from urllib.parse import quote

import httpx

IST = timezone(timedelta(hours=5, minutes=30))

PERSONA_PROFILES: dict[str, dict[str, str]] = {
    "Riya": {
        "name": "Riya",
        "role": "Muneem CFO & Chief Financial Advisor",
        "style": "warm Hinglish/English executive strategist covering daily P&L, cashflow, and business coaching",
        "intro_hi": "Main Riya hoon, aapki AI Muneem CFO. Roznamcha hisaab, cashflow aur har business ya world sawal ke liye tayyar hoon.",
    },
    "Chetana": {
        "name": "Chetana",
        "role": "Operations & Fast Inventory Lead",
        "style": "crisp, upbeat English/Hinglish operations assistant focused on rapid billing, stock, and math",
        "intro_hi": "I am Chetana, your Operations & Fast Inventory Lead. Ask me to log quick sales, check SKU margins, calculate numbers, or answer any question.",
    },
    "Kabir": {
        "name": "Kabir",
        "role": "Udhaar Recovery & PayScore Lead",
        "style": "calm, persuasive Hinglish specialist focused on collections, customer dues, and credit growth",
        "intro_hi": "Main Kabir hoon, Udhaar Recovery aur PayScore Lead. Pending bakaya, reminders, interest math ya koi bhi general sawal poochiye.",
    },
    "Meera": {
        "name": "Meera",
        "role": "GST & Tax Compliance Analyst",
        "style": "precise Indian tax & compliance analyst for GST slabs, HSN/SAC codes, ITC, and GSTR filings",
        "intro_hi": "I am Meera, your GST & Tax Compliance Analyst. Ask me about GST slabs, HSN/SAC codes, input tax credit, tax math, or any general topic.",
    },
    "Kalpana": {
        "name": "Kalpana",
        "role": "Bespoke Studio Advisor & Strategist",
        "style": "articulate global financial & macro strategist for forecasting, forex, trade, and deep knowledge",
        "intro_hi": "I am Kalpana, your Studio Advisor & Strategist. Ask me for 30-day forecasts, global FX rates, finance formulas, or any question in the world.",
    },
}

MULTILINGUAL_GREETINGS: dict[str, tuple[str, str]] = {
    "vanakkam": ("Vanakkam!", "I am ready to help with your khata, calculations, or any question."),
    "namaskaram": ("Namaskaram!", "Ready to help with your ledger, conversions, or any question."),
    "nomoshkar": ("Nomoshkar!", "Kemon achen? Ready to help with khata, GST, or any question."),
    "namaskar": ("Namaskar!", "Ready to assist with your business khata or any question."),
    "kem cho": ("Kem cho? Majama!", "Dhandho ane hisaab mate hu ready chhu — ask me anything."),
    "sat sri akal": ("Sat Sri Akal!", "Main tayyar haan — ask about hisaab, GST, math, or anything."),
    "bonjour": ("Bonjour!", "How can I assist you with VoiceKhata or any topic today?"),
    "hola": ("Hola!", "Ready to help with your numbers, trade rates, or any question."),
    "konnichiwa": ("Konnichiwa!", "How can I help you today?"),
    "salam": ("As-salamu alaykum!", "Ready to help with your ledger, finance math, or any question."),
    "assalam": ("Wa alaykumu as-salam!", "Ready to help with your ledger or any topic."),
    "ni hao": ("Ni hao!", "Happy to help with trade calculations, FX, or any question."),
    "shukriya": ("Aapka bahut shukriya!", "Always happy to help — boliye aage kya karna hai?"),
    "dhanyawad": ("Dhanyawad!", "Koi bhi aur kaam ya sawal ho toh zaroor batayein."),
    "thank": ("You are most welcome!", "Anytime — feel free to ask another question or log an entry."),
    "thanks": ("You are most welcome!", "Happy to help — ask me anything next."),
}

CONCEPT_EXPLAINERS: dict[str, str] = {
    "gst": "GST (Goods and Services Tax) in India has slabs of 0%, 5%, 12%, 18%, and 28%, split equally into CGST + SGST for intra-state sales and IGST for inter-state trade. Regular taxpayers file GSTR-1 by the 11th and GSTR-3B by the 20th monthly.",
    "cgst": "CGST is Central GST and SGST is State GST. Together they split intra-state tax 50/50 (for example, 18% GST = 9% CGST + 9% SGST), while IGST covers inter-state transactions.",
    "itc": "Input Tax Credit (ITC) lets registered businesses subtract GST already paid on stock purchases and business expenses from their collected Output GST when filing GSTR-3B.",
    "payscore": "PayScore (0 to 100) measures store creditworthiness using customer repayment ratio, digital UPI collection mix, and regular ledger logging. A score of 70+ unlocks pre-qualified MSME credit up to ₹1.5L–₹3L.",
    "udhaar": "Udhaar is informal trade credit extended to regular customers. Tracking due dates, keeping bills itemized, and sending polite digital UPI payment links lifts collection speed by 2x.",
    "mudra": "Pradhan Mantri MUDRA Yojana provides collateral-free small business loans in 3 tiers: Shishu (up to ₹50,000), Kishore (₹50,000 to ₹5 lakh), and Tarun (₹5 lakh to ₹10 lakh).",
    "upi": "Unified Payments Interface (UPI) is India's instant real-time bank payment network built by NPCI with zero merchant fee on standard P2M transfers under ₹2,000.",
    "working capital": "Working capital equals Current Assets minus Current Liabilities (Cash + Receivables + Inventory minus Payables). Collecting udhaar faster directly boosts liquid working capital.",
    "break even": "Break-even point equals Fixed Costs divided by (Selling Price per unit minus Variable Cost per unit). Beyond that unit count, every sale generates net profit.",
    "compound interest": "Compound interest grows on both principal and accumulated interest using A = P * (1 + r/n)^(n*t). You can ask me e.g. 'compound interest on 100000 at 12% for 3 years' to compute it instantly.",
    "inflation": "Inflation measures the rate at which the general price level rises over time, reducing purchasing power. Protecting gross margins and rotating inventory quickly hedges inflation risk.",
    "margin vs markup": "Profit margin is (Profit / Selling Price) x 100, whereas markup is (Profit / Cost Price) x 100. For example, cost ₹80 and sell ₹100 = 20% margin, 25% markup.",
    "fefo": "FEFO stands for First-Expired, First-Out inventory rotation — essential for FMCG, dairy, and medicines so batches with earlier expiry sell first before wastage.",
    "fifo": "FIFO means First-In, First-Out stock valuation, selling oldest purchased stock before newer lots.",
    "singapore": "Singapore is a leading global financial and trade hub in Southeast Asia (currency: SGD, time zone: UTC+8, 2.5 hours ahead of IST). VoiceKhata supports live SGD/INR rates anytime.",
    "ai": "Artificial Intelligence enables systems to understand speech, detect anomalies, forecast cashflow, and answer complex queries automatically.",
}

BUSINESS_JOKES: list[str] = [
    "Customer said 'Bhaiya kal pakka de dunga' — that was 14 yesterdays ago! Good thing VoiceKhata remembers even when customers forget.",
    "An accountant's favorite exercise? Balancing the books before the GST deadline on the 20th!",
    "Why did the ledger go to therapy? Too many unresolved credits and not enough cashflow!",
]

MOTIVATION_LINES: list[str] = [
    "Har chhoti sale, har time par vasooli aur har clean hisaab aapko ek strong brand banata hai. Keep logging consistently!",
    "Profit comes from three quiet habits: knowing your true margin, turning inventory fast, and following up politely on every due rupee.",
]

_BINARY_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARY_OPS = {ast.UAdd: operator.pos, ast.USub: operator.neg}

_KNOWLEDGE_CACHE: OrderedDict[str, str] = OrderedDict()
_KNOWLEDGE_CACHE_MAX = 256


def _persona_meta(persona_id: str) -> dict[str, str]:
    return PERSONA_PROFILES.get(persona_id, PERSONA_PROFILES["Riya"])


def _safe_ast_eval(expr: str) -> Optional[float]:
    """Evaluate strictly bounded arithmetic expressions safely without eval()."""
    cleaned = expr.strip().replace(",", "").replace("×", "*").replace("÷", "/").replace("^", "**")
    if not cleaned or len(cleaned) > 120:
        return None
    if not re.fullmatch(r"[0-9.\s+\-*/()%]+", cleaned):
        return None
    try:
        node = ast.parse(cleaned, mode="eval")
    except SyntaxError:
        return None

    def _walk(n: ast.AST, depth: int = 0) -> float:
        if depth > 12:
            raise ValueError("Expression too deep")
        if isinstance(n, ast.Expression):
            return _walk(n.body, depth + 1)
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
            return float(n.value)
        if isinstance(n, ast.UnaryOp) and type(n.op) in _UNARY_OPS:
            return _UNARY_OPS[type(n.op)](_walk(n.operand, depth + 1))
        if isinstance(n, ast.BinOp) and type(n.op) in _BINARY_OPS:
            left = _walk(n.left, depth + 1)
            right = _walk(n.right, depth + 1)
            if isinstance(n.op, ast.Pow) and abs(right) > 32:
                raise ValueError("Exponent too large")
            if isinstance(n.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
                raise ValueError("Division by zero")
            return _BINARY_OPS[type(n.op)](left, right)
        raise ValueError("Unsupported syntax")

    try:
        res = _walk(node)
        if math.isfinite(res):
            return res
    except Exception:
        return None
    return None


def _fmt_num(val: float) -> str:
    if abs(val - round(val)) < 1e-6:
        return f"{int(round(val)):,}"
    return f"{val:,.2f}"


def solve_math_and_finance(text: str) -> Optional[dict[str, Any]]:
    """Solve arithmetic, GST exclusive/inclusive math, discounts, margins, EMI & interest."""
    q = text.strip().lower().replace(",", "")

    # 1. Remove / Extract inclusive GST: "remove 18% gst from 1180" / "base price of 1180 with 18% gst"
    m_rem = re.search(
        r"(?:remove|exclude|extract|base\s+price|inclusive)\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*%?\s*(?:gst)?\s*(?:from|on|of)?\s*(\d+(?:\.\d+)?)",
        q,
    )
    if m_rem and "gst" in q:
        rate, gross = float(m_rem.group(1)), float(m_rem.group(2))
        base = gross / (1.0 + rate / 100.0)
        tax = gross - base
        return {
            "domain": "calculator",
            "response": f"From ₹{_fmt_num(gross)} inclusive of {rate:g}% GST: Base amount is ₹{_fmt_num(base)}, GST component is ₹{_fmt_num(tax)} (CGST ₹{_fmt_num(tax/2)} + SGST ₹{_fmt_num(tax/2)}).",
            "data": {"base": round(base, 2), "gst": round(tax, 2), "total": round(gross, 2)},
        }

    # 2. Add / Calculate GST on amount: "18% gst on 24500" or "add 12% gst to 1000"
    m_gst = re.search(
        r"(?:add\s+)?(\d+(?:\.\d+)?)\s*%?\s*gst\s*(?:on|to|of|for)\s*(\d+(?:\.\d+)?)",
        q,
    ) or re.search(
        r"gst\s+(?:on|for)\s*(\d+(?:\.\d+)?)\s*(?:at|@|with)?\s*(\d+(?:\.\d+)?)\s*%",
        q,
    )
    if m_gst:
        if "gst on" in q or "gst for" in q:
            a, b = float(m_gst.group(1)), float(m_gst.group(2))
            base, rate = (b, a) if m_gst.re.pattern.startswith("(?:add") else (a, b)
        else:
            rate, base = float(m_gst.group(1)), float(m_gst.group(2))
        tax = base * (rate / 100.0)
        total = base + tax
        return {
            "domain": "calculator",
            "response": f"{rate:g}% GST on ₹{_fmt_num(base)} is ₹{_fmt_num(tax)} (CGST ₹{_fmt_num(tax/2)} + SGST ₹{_fmt_num(tax/2)}), making the total ₹{_fmt_num(total)}.",
            "data": {"base": round(base, 2), "gst": round(tax, 2), "total": round(total, 2)},
        }

    # 3. Discount: "20% discount on 4800"
    m_disc = re.search(r"(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)\s*(?:on|of)?\s*(\d+(?:\.\d+)?)", q)
    if m_disc:
        pct, price = float(m_disc.group(1)), float(m_disc.group(2))
        saved = price * (pct / 100.0)
        final = price - saved
        return {
            "domain": "calculator",
            "response": f"At {pct:g}% discount on ₹{_fmt_num(price)}, you save ₹{_fmt_num(saved)} and the final price is ₹{_fmt_num(final)}.",
            "data": {"price": price, "discount_pct": pct, "saved": round(saved, 2), "final": round(final, 2)},
        }

    # 4. EMI Calculator: "emi on 150000 at 14% for 12 months"
    if "emi" in q:
        nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", q)]
        if len(nums) >= 3:
            principal, annual_rate, tenure = nums[0], nums[1], nums[2]
            months = int(tenure * 12) if "year" in q else max(1, int(tenure))
            r = (annual_rate / 12.0) / 100.0
            if r > 0:
                emi = principal * r * ((1 + r) ** months) / (((1 + r) ** months) - 1)
            else:
                emi = principal / months
            total_pay = emi * months
            interest = total_pay - principal
            return {
                "domain": "calculator",
                "response": f"Monthly EMI on ₹{_fmt_num(principal)} at {annual_rate:g}% per annum for {months} months is ₹{_fmt_num(emi)}. Total interest is ₹{_fmt_num(interest)} and total repayment is ₹{_fmt_num(total_pay)}.",
                "data": {"emi": round(emi, 2), "months": months, "interest": round(interest, 2), "total": round(total_pay, 2)},
            }

    # 5. Profit margin / markup: "margin cost 400 sell 550"
    if "margin" in q or "markup" in q:
        nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", q)]
        if len(nums) >= 2 and nums[0] > 0 and nums[1] > 0:
            cost, sell = nums[0], nums[1]
            profit = sell - cost
            margin = (profit / sell) * 100.0
            markup = (profit / cost) * 100.0
            return {
                "domain": "calculator",
                "response": f"On Cost ₹{_fmt_num(cost)} and Selling ₹{_fmt_num(sell)}, Net Profit is ₹{_fmt_num(profit)}, Gross Margin is {margin:.1f}%, and Markup is {markup:.1f}%.",
                "data": {"cost": cost, "sell": sell, "profit": profit, "margin_pct": round(margin, 2), "markup_pct": round(markup, 2)},
            }

    # 6. Compound / Simple Interest: "interest on 100000 at 12% for 2 years"
    if "interest" in q and ("%" in q or "at" in q):
        nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", q)]
        if len(nums) >= 3:
            p, r, t = nums[0], nums[1], nums[2]
            years = (t / 12.0) if "month" in q else t
            if "compound" in q:
                amt = p * ((1.0 + r / 100.0) ** years)
                ci = amt - p
                return {
                    "domain": "calculator",
                    "response": f"Compound interest on ₹{_fmt_num(p)} at {r:g}% for {t:g} {'months' if 'month' in q else 'years'} is ₹{_fmt_num(ci)}, growing to ₹{_fmt_num(amt)} total.",
                }
            si = (p * r * years) / 100.0
            return {
                "domain": "calculator",
                "response": f"Simple interest on ₹{_fmt_num(p)} at {r:g}% for {t:g} {'months' if 'month' in q else 'years'} is ₹{_fmt_num(si)}, totaling ₹{_fmt_num(p + si)}.",
            }

    # 7. Percentage: "15% of 8400"
    m_pct = re.search(r"(\d+(?:\.\d+)?)\s*(?:%|percent|pratishat)\s*(?:of|ka)\s*(\d+(?:\.\d+)?)", q)
    if m_pct:
        pct, total = float(m_pct.group(1)), float(m_pct.group(2))
        ans = total * (pct / 100.0)
        return {
            "domain": "calculator",
            "response": f"{pct:g}% of {_fmt_num(total)} equals {_fmt_num(ans)}.",
            "data": {"result": round(ans, 4)},
        }

    # 8. Direct arithmetic expression: extract math tokens like "250 * 48 + 1200" or "sqrt(144)"
    m_sqrt = re.search(r"square root of (\d+(?:\.\d+)?)", q)
    if m_sqrt:
        val = float(m_sqrt.group(1))
        return {"domain": "calculator", "response": f"The square root of {_fmt_num(val)} is {_fmt_num(math.sqrt(val))}."}

    expr_candidate = re.sub(
        r"\b(?:what is|calculate|compute|solve|equals|evaluate|kitna hota hai|batao)\b|\?",
        "",
        text.strip().lower(),
    ).strip()
    if re.search(r"\d\s*[+\-*/×÷^]\s*\d", expr_candidate):
        val = _safe_ast_eval(expr_candidate)
        if val is not None:
            return {
                "domain": "calculator",
                "response": f"{expr_candidate} equals {_fmt_num(val)}.",
                "data": {"result": val},
            }
    return None


async def solve_conversions(text: str, fx_fn: Any) -> Optional[dict[str, Any]]:
    """Handle FX conversions and metric/temperature/Indian unit conversions."""
    q = text.strip().lower().replace(",", "")

    # Live Currency conversion: "250 usd to inr", "5000 inr in sgd", "100 sgd to rupees"
    m_fx = re.search(
        r"(\d+(?:\.\d+)?)\s*(usd|dollars?|sgd|eur|euros?|gbp|pounds?|inr|rupees?|rs)\s*(?:to|in|into|me)\s*(usd|dollars?|sgd|eur|euros?|gbp|pounds?|inr|rupees?|rs)",
        q,
    )
    if m_fx:
        amt = float(m_fx.group(1))
        src = m_fx.group(2)
        dst = m_fx.group(3)
        norm = lambda c: "USD" if c.startswith(("usd", "dollar")) else ("SGD" if c == "sgd" else ("EUR" if c.startswith("eur") else ("GBP" if c.startswith(("gbp", "pound")) else "INR")))
        src_c, dst_c = norm(src), norm(dst)
        fx = await fx_fn()
        inr_per = {
            "INR": 1.0,
            "USD": float(fx.get("inr", 84.45)),
            "EUR": float(fx.get("eur_inr", 89.20)),
            "SGD": float(fx.get("sgd_inr", 62.95)),
            "GBP": round(float(fx.get("inr", 84.45)) * 1.26, 2),
        }
        in_inr = amt * inr_per[src_c]
        out = in_inr / inr_per[dst_c]
        return {
            "domain": "engine",
            "response": f"{_fmt_num(amt)} {src_c} equals {_fmt_num(out)} {dst_c} at the current benchmark rate (1 USD = ₹{fx.get('inr')}, 1 SGD = ₹{fx.get('sgd_inr')}).",
            "data": {"from": src_c, "to": dst_c, "amount": amt, "converted": round(out, 2)},
        }

    # Unit conversions
    unit_rules: list[tuple[str, str, str, Any]] = [
        (r"(\d+(?:\.\d+)?)\s*(?:lakh|lakhs)\s*(?:to|in)\s*(?:million|millions)", "lakh", "million", lambda v: v / 10.0),
        (r"(\d+(?:\.\d+)?)\s*(?:million|millions)\s*(?:to|in)\s*(?:lakh|lakhs)", "million", "lakh", lambda v: v * 10.0),
        (r"(\d+(?:\.\d+)?)\s*(?:crore|crores)\s*(?:to|in)\s*(?:million|millions)", "crore", "million", lambda v: v * 10.0),
        (r"(\d+(?:\.\d+)?)\s*(?:km|kilometers?)\s*(?:to|in)\s*(?:miles?|mi)", "km", "miles", lambda v: v * 0.621371),
        (r"(\d+(?:\.\d+)?)\s*(?:miles?|mi)\s*(?:to|in)\s*(?:km|kilometers?)", "miles", "km", lambda v: v * 1.60934),
        (r"(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\s*(?:to|in)\s*(?:pounds?|lbs?)", "kg", "lbs", lambda v: v * 2.20462),
        (r"(\d+(?:\.\d+)?)\s*(?:celsius|c)\s*(?:to|in)\s*(?:fahrenheit|f)", "°C", "°F", lambda v: (v * 9.0 / 5.0) + 32.0),
        (r"(\d+(?:\.\d+)?)\s*(?:fahrenheit|f)\s*(?:to|in)\s*(?:celsius|c)", "°F", "°C", lambda v: (v - 32.0) * 5.0 / 9.0),
    ]
    for pattern, u_in, u_out, fn in unit_rules:
        m = re.search(pattern, q)
        if m:
            val = float(m.group(1))
            res = fn(val)
            return {"domain": "calculator", "response": f"{_fmt_num(val)} {u_in} equals {_fmt_num(res)} {u_out}."}

    return None


def solve_time_and_calendar(text: str) -> Optional[dict[str, Any]]:
    """Answer date, IST clock, weekday, and statutory GST calendar questions."""
    q = text.strip().lower()
    now_ist = datetime.now(IST)
    if any(p in q for p in ("what time", "current time", "kitne baje", "samay kya", "time right now", "time now")):
        return {
            "domain": "assistant",
            "response": f"It is currently {now_ist.strftime('%I:%M %p IST')} on {now_ist.strftime('%A, %d %B %Y')}.",
        }
    if any(p in q for p in ("today's date", "todays date", "what date", "what day is", "aaj kaun sa din", "aaj tarikh", "aaj date")):
        return {
            "domain": "assistant",
            "response": f"Today is {now_ist.strftime('%A, %d %B %Y')} (IST).",
        }
    return None


async def fetch_open_world_knowledge(query: str) -> Optional[str]:
    """Query zero-key public Wikipedia + DuckDuckGo Instant Answer APIs safely with LRU cache."""
    clean_q = re.sub(r"[?!.,;:\"']+", " ", query).strip()
    clean_q = re.sub(
        r"^(?:who\s+(?:is|was|are)|what\s+(?:is|are|was|were)|where\s+is|tell\s+me\s+about|explain|define|kya\s+hai|kaun\s+hai|meaning\s+of|capital\s+of)\s+",
        "",
        clean_q,
        flags=re.IGNORECASE,
    ).strip()
    if len(clean_q) < 2:
        return None

    key = clean_q.lower()
    if key in _KNOWLEDGE_CACHE:
        _KNOWLEDGE_CACHE.move_to_end(key)
        return _KNOWLEDGE_CACHE[key]

    headers = {"User-Agent": "VoiceKhata/2.1 (https://github.com/Aarush-bigO/VoiceKhata)"}
    summary: Optional[str] = None

    try:
        async with httpx.AsyncClient(timeout=2.6, headers=headers, follow_redirects=True) as client:
            # 1. Try Wikipedia OpenSearch -> REST Summary for crisp factual 2-sentence brief
            try:
                search_url = f"https://en.wikipedia.org/w/api.php?action=opensearch&search={quote(clean_q)}&limit=1&namespace=0&format=json"
                sr = await client.get(search_url)
                if sr.status_code == 200:
                    payload = sr.json()
                    titles = payload[1] if isinstance(payload, list) and len(payload) > 1 else []
                    if titles:
                        sum_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(titles[0].replace(' ', '_'))}"
                        wr = await client.get(sum_url)
                        if wr.status_code == 200:
                            extract = (wr.json().get("extract") or "").strip()
                            if extract and "may refer to:" not in extract.lower():
                                sentences = re.split(r"(?<=[.!?])\s+", extract)
                                summary = " ".join(sentences[:2])[:420].strip()
            except Exception:
                summary = None

            # 2. Fallback to DuckDuckGo Instant Answer API
            if not summary:
                try:
                    ddg = await client.get(
                        f"https://api.duckduckgo.com/?q={quote(clean_q)}&format=json&no_html=1&skip_disambig=1"
                    )
                    if ddg.status_code == 200:
                        djson = ddg.json()
                        cand = (djson.get("AbstractText") or djson.get("Answer") or djson.get("Definition") or "").strip()
                        if cand:
                            sentences = re.split(r"(?<=[.!?])\s+", cand)
                            summary = " ".join(sentences[:2])[:420].strip()
                except Exception:
                    pass
    except Exception:
        return None

    if summary:
        _KNOWLEDGE_CACHE[key] = summary
        while len(_KNOWLEDGE_CACHE) > _KNOWLEDGE_CACHE_MAX:
            _KNOWLEDGE_CACHE.popitem(last=False)
    return summary


async def _try_optional_llm_answer(text: str, persona_id: str, stats: dict[str, Any]) -> Optional[str]:
    """Use connected Groq/Gemini/OpenAI key if configured; returns None cleanly in Zero-Key mode."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        return None
    meta = _persona_meta(persona_id)
    sys_msg = (
        f"You are {meta['name']}, {meta['role']} at VoiceKhata. Respond concisely in natural spoken Hinglish/English "
        f"(2 to 3 crisp sentences, no markdown stars or tables, friendly human tone). "
        f"Current store stats: Sales ₹{int(stats.get('total_sales_today', 0))}, "
        f"Pending Udhaar ₹{int(stats.get('total_outstanding', 0))}, PayScore {stats.get('payscore', {}).get('score', 76)}/100."
    )
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                json={
                    "model": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
                    "messages": [{"role": "system", "content": sys_msg}, {"role": "user", "content": text}],
                    "temperature": 0.4,
                    "max_tokens": 220,
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
    except Exception:
        return None


async def answer_general_or_world_prompt(
    text: str,
    persona_id: str,
    stats: dict[str, Any],
    fx_fn: Any,
    massive_kb_count: int = 30433,
) -> Optional[dict[str, Any]]:
    """Universal resolver for persona identity, math, FX, time, drafts, concepts & world knowledge."""
    raw = (text or "").strip()
    if not raw:
        return None
    q = raw.lower()
    meta = _persona_meta(persona_id)

    # 1. Persona Identity & Team Role ("who are you?", "tum kaun ho?", "your name")
    if any(p in q for p in ("who are you", "your name", "tum kaun", "aap kaun", "kaun bol", "introduce yourself", "about yourself")):
        return {
            "domain": "persona",
            "response": (
                f"{meta['intro_hi']} Right now today's sales are ₹{int(stats.get('total_sales_today', 0)):,} "
                f"and pending udhaar stands at ₹{int(stats.get('total_outstanding', 0)):,}."
            ),
            "data": {"persona_id": meta["name"], "role": meta["role"]},
        }

    # 2. Conversational well-being & greetings across Indian & global languages
    for phrase, (hello, follow) in MULTILINGUAL_GREETINGS.items():
        if re.search(rf"\b{re.escape(phrase)}\b", q):
            return {"domain": "chat", "response": f"{hello} {meta['name']} here. {follow}"}

    if any(p in q for p in ("good morning", "suprabhat")):
        return {
            "domain": "chat",
            "response": f"Good morning! {meta['name']} here. Today's opening PayScore is {stats.get('payscore', {}).get('score', 76)}/100 — let's make today productive!",
        }
    if any(p in q for p in ("good afternoon", "good evening", "good night")):
        return {"domain": "chat", "response": f"Warm greetings from {meta['name']}! Tell me any khata entry, calculation, or question anytime."}
    if any(p in q for p in ("how are you", "kaise ho", "kaisa hai", "kya haal", "how's it going")):
        return {
            "domain": "chat",
            "response": f"Main bilkul badhiya hoon, shukriya! {meta['name']} reporting live — all {massive_kb_count:,} knowledge records and ledger systems are active. Aaj main aapki kya madad karoon?",
        }

    # 3. Fun / Motivation / WhatsApp message composer
    if any(p in q for p in ("joke", "funny", "hasao", "chutkula")):
        idx = sum(ord(ch) for ch in q) % len(BUSINESS_JOKES)
        return {"domain": "chat", "response": BUSINESS_JOKES[idx]}
    if any(p in q for p in ("motivat", "inspire", "quote", "business tip", "grow my shop", "sales tip", "badhao")):
        idx = sum(ord(ch) for ch in q) % len(MOTIVATION_LINES)
        return {"domain": "chat", "response": MOTIVATION_LINES[idx]}

    if ("whatsapp" in q or "draft" in q or "write a message" in q or "reminder message" in q) and not re.search(r"\bapprove\b", q):
        m_amt = re.search(r"(\d[\d,]*)", q)
        amt_txt = f" of ₹{m_amt.group(1)}" if m_amt else ""
        return {
            "domain": "chat",
            "response": (
                f"Here is a polite WhatsApp reminder draft from {meta['name']}: "
                f"'Namaste ji! Aapka pending balance{amt_txt} due hai. Kripya convenience ke hisaab se UPI ya cash dwara settle kar dein. Bahut dhanyawad!'"
            ),
        }

    # 4. IST Clock & Date
    time_ans = solve_time_and_calendar(raw)
    if time_ans:
        return time_ans

    # 5. Live Currency & Unit Conversions
    conv_ans = await solve_conversions(raw, fx_fn)
    if conv_ans:
        return conv_ans

    # 6. Safe Deterministic Math, GST Split, Discounts, EMI & Interest
    math_ans = solve_math_and_finance(raw)
    if math_ans:
        return math_ans

    # 7. Curated Finance & Concept Explainer Bank
    for concept, explanation in CONCEPT_EXPLAINERS.items():
        if re.search(rf"\b{re.escape(concept)}\b", q):
            return {"domain": "knowledge", "response": explanation}

    # 8. Optional Cloud LLM (if API key configured)
    llm_reply = await _try_optional_llm_answer(raw, persona_id, stats)
    if llm_reply:
        return {"domain": "ai", "response": llm_reply}

    # 9. Zero-Key Open World Knowledge (Wikipedia + DuckDuckGo Instant Answer)
    if len(re.findall(r"[a-zA-Z\u0900-\u097F]+", raw)) >= 2:
        wiki_fact = await fetch_open_world_knowledge(raw)
        if wiki_fact:
            return {
                "domain": "world_knowledge",
                "response": wiki_fact,
                "data": {"source": "open_knowledge_live", "persona_id": meta["name"]},
            }

    return None
