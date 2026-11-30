"""Voice NLU processor — Compositional Indian Numerals, Multi-Command Splitting, Zero-Key Hinglish/Devanagari Parser.

Runs completely offline with ZERO secret keys.
Automatically upgrades to Groq Llama-3.3-70b when GROQ_API_KEY is configured.
"""

import os
import re
import json
import time
import httpx
from typing import Literal, Optional
from pydantic import BaseModel, Field

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

# ── Devanagari digits translation ────────────────────────────────────
DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

# ── Compositional Hindi/Hinglish units (0-99) + Devanagari ───────────
HINDI_UNITS: dict[str, float] = {
    "zero": 0, "shunya": 0, "ek": 1, "एक": 1, "do": 2, "दो": 2,
    "teen": 3, "तीन": 3, "char": 4, "चार": 4, "paanch": 5, "panch": 5, "पांच": 5, "पाँच": 5,
    "chhah": 6, "chhe": 6, "che": 6, "छह": 6, "saat": 7, "सात": 7,
    "aath": 8, "आठ": 8, "nau": 9, "नौ": 9, "das": 10, "दस": 10,
    "gyarah": 11, "gyara": 11, "ग्यारह": 11, "barah": 12, "bara": 12, "बारह": 12,
    "terah": 13, "tera": 13, "तेरह": 13, "chaudah": 14, "chauda": 14, "चौदह": 14,
    "pandrah": 15, "pandra": 15, "पंद्रह": 15, "solah": 16, "sola": 16, "सोलह": 16,
    "satrah": 17, "satra": 17, "सत्रह": 17, "athaarah": 18, "athara": 18, "अठारह": 18,
    "unees": 19, "unnis": 19, "उन्नीस": 19, "bees": 20, "बीस": 20,
    "ikkees": 21, "baees": 22, "tees": 30, "तीस": 30,
    "pachees": 25, "pachis": 25, "पच्चीस": 25,
    "paintees": 35, "chaalees": 40, "chalis": 40, "चालीस": 40,
    "pachaas": 50, "pachas": 50, "पचास": 50, "fifty": 50,
    "saath": 60, "साठ": 60, "sattar": 70, "सत्तर": 70,
    "pachattar": 75, "assi": 80, "अस्सी": 80, "nabbe": 90, "नब्बे": 90,
}

HINDI_MULTIPLIERS: dict[str, float] = {
    "sau": 100, "so": 100, "सौ": 100, "hundred": 100,
    "hazaar": 1000, "hazar": 1000, "hajaar": 1000, "हजार": 1000, "हज़ार": 1000, "thousand": 1000,
    "lakh": 100000, "laakh": 100000, "lac": 100000, "लाख": 100000,
    "crore": 10000000, "karod": 10000000, "करोड़": 10000000,
}

FRACTIONAL_PREFIXES: dict[str, tuple[str, float]] = {
    "dedh": ("exact_mul", 1.5),
    "डेढ़": ("exact_mul", 1.5),
    "dhai": ("exact_mul", 2.5),
    "ढाई": ("exact_mul", 2.5),
    "sawa": ("add_quarter", 0.25),
    "सवा": ("add_quarter", 0.25),
    "paune": ("sub_quarter", -0.25),
    "पौने": ("sub_quarter", -0.25),
    "saadhe": ("add_half", 0.5),
    "sadhe": ("add_half", 0.5),
    "साढ़े": ("add_half", 0.5),
}

# ── HSN / GST Mapping ────────────────────────────────────────────────
HSN_MAP: dict[str, tuple[str, float]] = {
    "saree": ("5407", 5.0), "साड़ी": ("5407", 5.0),
    "textile": ("5407", 5.0), "kapda": ("5407", 5.0), "कपड़ा": ("5407", 5.0),
    "chawal": ("1006", 5.0), "चावल": ("1006", 5.0), "rice": ("1006", 5.0),
    "atta": ("1101", 0.0), "aata": ("1101", 0.0), "आटा": ("1101", 0.0), "flour": ("1101", 0.0),
    "daal": ("0713", 0.0), "dal": ("0713", 0.0), "दाल": ("0713", 0.0),
    "tel": ("1507", 5.0), "तेल": ("1507", 5.0), "oil": ("1507", 5.0),
    "cheeni": ("1701", 5.0), "चीनी": ("1701", 5.0), "sugar": ("1701", 5.0),
    "chai": ("0902", 5.0), "चाय": ("0902", 5.0), "tea": ("0902", 5.0),
    "doodh": ("0401", 0.0), "दूध": ("0401", 0.0), "milk": ("0401", 0.0),
    "ghee": ("0405", 12.0), "घी": ("0405", 12.0),
    "paneer": ("0406", 5.0), "पनीर": ("0406", 5.0),
    "sabun": ("3401", 18.0), "साबुन": ("3401", 18.0), "soap": ("3401", 18.0),
    "shampoo": ("3305", 18.0), "biscuit": ("1905", 18.0), "बिस्कुट": ("1905", 18.0),
    "maggi": ("1902", 12.0), "masala": ("0910", 5.0), "मसाला": ("0910", 5.0),
    "rent": ("9972", 18.0), "kiraya": ("9972", 18.0), "किराया": ("9972", 18.0),
    "bijli": ("9986", 0.0), "बिजली": ("9986", 0.0), "electricity": ("9986", 0.0),
    "stock": ("2106", 5.0), "सामान": ("2106", 5.0),
}

# Dynamically enrich HSN_MAP with Munim-AI HSN/SAC catalog if present
try:
    from pathlib import Path as _Path
    _hsn_path = _Path(__file__).resolve().parent / "data" / "hsn_codes.json"
    if _hsn_path.exists():
        _hsn_json = json.loads(_hsn_path.read_text(encoding="utf-8"))
        _rates_by_code = {str(x["hsn"]): float(x["gst_rate"]) for x in _hsn_json.get("common_codes", [])}
        _rates_by_code.update({str(x["sac"]): float(x["gst_rate"]) for x in _hsn_json.get("sac_codes", [])})
        for _kw, _code in (_hsn_json.get("category_to_hsn_mapping") or {}).items():
            _k = str(_kw).strip().lower()
            _c = str(_code)
            if _k and _k not in HSN_MAP:
                HSN_MAP[_k] = (_c, _rates_by_code.get(_c, 5.0))
except Exception:
    pass

NAME_INDICATORS = [
    "ne", "ka", "ke", "ki", "ko", "se", "bhai", "ji", "didi", "aunty", "uncle",
    "madam", "sir", "sahab", "seth", "bhaiya", "store", "traders", "textiles",
    "ने", "का", "के", "की", "को", "से", "भाई", "जी", "स्टोर", "ट्रेडर्स",
]

INVOICE_PHRASES = [
    "invoice", "pakka bill", "gst bill", "tax invoice", "bill banao",
    "bill bana", "bill bhejo", "parchi banao", "receipt", "create bill",
    "generate bill", "इनवॉइस", "बिल बनाओ",
]
REFUND_PHRASES = [
    "refund", "credit note", "sale return", "saman wapas", "maal wapas",
    "item return", "defective", "kharab", "returned items", "वापसी", "रिफंड", "सामान वापस",
]
EXPENSE_WORDS = [
    "rent", "kiraya", "bijli", "electricity", "bill", "kharcha", "expense",
    "kharida", "khareed", "bought", "purchased", "spent", "paid", "salary",
    "tankhah", "diesel", "petrol", "bhada", "freight", "courier", "transport",
    "maintenance", "repair", "wifi", "internet", "stock",
    "किराया", "बिजली", "बिल", "खर्चा", "खर्च", "खरीदा", "तनख्वाह", "भाड़ा",
]
CREDIT_WORDS = [
    "udhaar", "udhar", "credit", "khata", "baaki", "baad mein", "likh lo", "likho",
    "liya", "le gaya", "le gayi", "lent", "on credit", "pay later", "bakaya",
    "उधार", "उधारी", "खाता", "बाकी", "लिखो", "लिख", "लिया",
]
PAYMENT_WORDS = [
    "wapas", "return", "settle", "settled", "chuka", "chukta", "jama", "bharpai",
    "received", "vasooli", "recovery", "वापस", "जमा", "चुका", "भुगतान",
]
REMIND_WORDS = [
    "remind", "reminder", "whatsapp", "bhejo", "yaad dilao", "collect", "रिमाइंडर", "याद", "भेजो",
]
QUERY_WORDS = [
    "kitna", "कितना", "कितने", "total", "how much", "how many", "balance", "summary",
    "hisaab", "hisab", "हिसाब", "kaisa raha", "कैसा रहा", "profit", "munafa", "मुनाफा",
    "loss", "net", "stock batao", "gst", "gstr", "itc", "hsn", "sac", "tax",
    "score", "payscore", "loan", "eligible", "scheme", "schemes", "mudra", "pmegp", "cgtmse",
    "forecast", "predict", "projection", "crunch", "festival", "liquidity",
    "mandi", "rate", "bhav", "price", "sku", "fefo", "expiry", "inventory",
    "ifsc", "branch", "fx", "forex", "usd", "sgd", "eur", "dollar", "exchange",
    "agent", "agents", "heartbeat", "approval", "approvals", "pending",
    "anomaly", "anomalies", "fraud", "watchdog", "audit", "suspicious", "scam",
    "upi error", "u19", "u30", "u69", "npci", "dispute", "bandit", "thompson",
    "strategy", "aushadhi", "medicine", "railmadad", "kisan", "mcp", "tools",
    "briefing", "morning", "what", "who", "which", "when", "where", "list",
    "show", "tell", "check", "verify", "explain", "meaning", "status", "help",
    "namaste", "hello", "kya", "kaun", "kab", "kaise", "बताओ", "क्या", "कौन", "कब",
]
SALE_WORDS = [
    "mila", "mile", "mili", "aaya", "aaye", "aayi", "becha", "bechi", "bech",
    "bikri", "sale", "sold", "earning", "earned", "revenue", "gpay", "google pay", "phonepe",
    "paytm", "upi", "मिला", "मिले", "आया", "आये", "बेचा", "बेची", "बिक्री", "गूगल पे", "फोनपे",
]


def _has_term(text_lower: str, term: str) -> bool:
    """Boundary-safe keyword/phrase match (prevents 'hotel' matching 'tel' or 'parent' matching 'rent')."""
    if term.isascii():
        return bool(re.search(rf"\b{re.escape(term)}\b", text_lower))
    return bool(re.search(rf"(?<![\w\u0900-\u097F]){re.escape(term)}(?![\w\u0900-\u097F])", text_lower))


def _normalize_text(text: str) -> str:
    t = text.translate(DEVANAGARI_DIGITS)
    # Remove Indian currency commas (1,50,000 -> 150000)
    t = re.sub(r"(?<=\d),(?=\d)", "", t)
    # Split joined colloquialisms
    t = re.sub(r"\b(ek|do|teen|char|paanch|panch|dedh|dhai)(sau|so|hazaar|hazar)\b", r"\1 \2", t, flags=re.I)
    return t


def parse_indian_amount(text: str) -> Optional[float]:
    """Compositional Indian/Hinglish/Devanagari monetary parser with fractionals & multipliers."""
    norm = _normalize_text(text)
    t = norm.lower()

    # Handle shorthand: 5k -> 5000, 2.5L -> 250000, 1.5cr -> 15000000
    m_k = re.search(r"\b(\d+(?:\.\d+)?)\s*k\b", t)
    if m_k:
        return float(m_k.group(1)) * 1000
    m_l = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|laakh)\b", t)
    if m_l:
        return float(m_l.group(1)) * 100000
    m_cr = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:cr|crore|karod)\b", t)
    if m_cr:
        return float(m_cr.group(1)) * 10000000

    # Strip non-money quantity/date phrases ("2 kilo", "15 tarikh", "3 din", "3 saree")
    cleaned = re.sub(
        r"\b\d+\s*(?:kg|kilo|gm|gram|litre|l|pcs|piece|pkt|packet|darjan|dozen|din|days?|tarikh|saree|shirt)\b",
        " ",
        t,
    )

    tokens = re.findall(r"[\d.]+|[a-zA-Z\u0900-\u097F]+", cleaned)

    # Pass 1: Look for compositional Hindi/digit multiplier sequences (e.g. "sawa teen hazaar", "15 hazaar")
    total = 0.0
    current = 0.0
    found_word_num = False
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok in FRACTIONAL_PREFIXES:
            kind, frac = FRACTIONAL_PREFIXES[tok]
            nxt = tokens[i + 1] if i + 1 < len(tokens) else ""
            nxt2 = tokens[i + 2] if i + 2 < len(tokens) else ""

            if kind == "exact_mul" and nxt in HINDI_MULTIPLIERS:
                total += frac * HINDI_MULTIPLIERS[nxt]
                found_word_num = True
                i += 2
                continue
            # e.g., "sawa teen hazaar" -> (3 + 0.25) * 1000; "sawa hazaar" -> 1.25 * 1000
            if nxt in HINDI_MULTIPLIERS:
                mul = HINDI_MULTIPLIERS[nxt]
                base = 1.0 + frac
                total += base * mul
                found_word_num = True
                i += 2
                continue
            if nxt in HINDI_UNITS and nxt2 in HINDI_MULTIPLIERS:
                base = HINDI_UNITS[nxt] + frac
                total += base * HINDI_MULTIPLIERS[nxt2]
                found_word_num = True
                i += 3
                continue
            if nxt in HINDI_UNITS:
                total += HINDI_UNITS[nxt] + frac
                found_word_num = True
                i += 2
                continue
        elif tok in HINDI_UNITS:
            current += HINDI_UNITS[tok]
            found_word_num = True
        elif tok.replace(".", "", 1).isdigit():
            val = float(tok)
            nxt = tokens[i + 1] if i + 1 < len(tokens) else ""
            if nxt in HINDI_MULTIPLIERS:
                total += val * HINDI_MULTIPLIERS[nxt]
                found_word_num = True
                i += 2
                continue
            current += val
        elif tok in HINDI_MULTIPLIERS:
            mul = HINDI_MULTIPLIERS[tok]
            if current == 0:
                current = 1.0
            total += current * mul
            current = 0.0
            found_word_num = True
        else:
            if current > 0 and found_word_num:
                total += current
                current = 0.0
        i += 1

    if found_word_num:
        return round(total + current, 2)

    # Pass 2: Standard numeric amounts (prefer >= 10 when small qty numbers also exist)
    nums = [float(n) for n in re.findall(r"\b\d+(?:\.\d+)?\b", cleaned)]
    if nums:
        return max(nums)

    fallback_nums = [float(n) for n in re.findall(r"\b\d+(?:\.\d+)?\b", norm)]
    return max(fallback_nums) if fallback_nums else None


def extract_payment_mode(text: str, entry_type: str) -> str:
    t = text.lower()
    if any(_has_term(t, w) for w in ["upi", "paytm", "gpay", "google pay", "phonepe", "online", "qr", "digital", "यूपीआई", "पेटीएम", "गूगल पे", "फोनपे", "ऑनलाइन"]):
        return "upi"
    if any(_has_term(t, w) for w in ["cash", "naqad", "nagad", "rokda", "नकद", "कैश"]):
        return "cash"
    return "credit" if entry_type == "credit" else "cash"


def extract_name(text: str, entry_type: str) -> str:
    """Extract customer/vendor name using Hinglish, Devanagari, and English syntactic markers."""
    words = re.findall(r"[A-Za-z0-9'\u0900-\u097F]+", text)
    skip = {
        "aaj", "kal", "abhi", "ye", "wo", "us", "is", "my", "our", "the", "a", "an",
        "mera", "meri", "mere", "uska", "parson", "today", "yesterday", "tomorrow",
        "rs", "rupay", "rupaye", "rupees", "cash", "upi", "gpay", "phonepe", "paytm",
        "online", "digital", "credit", "mein", "udhaar", "udhar", "pending", "due",
        "bakaya", "baaki", "total", "summary", "net", "profit", "munafa", "loss",
        "sales", "sale", "bikri", "revenue", "expense", "kharcha", "paid", "payment",
        "sold", "bought", "purchased", "spent", "received", "lent", "gave", "give",
        "created", "create", "make", "generate", "send", "remind", "reminder", "settle",
        "check", "show", "list", "tell", "find", "search", "get", "verify", "explain",
        "run", "open", "what", "who", "which", "when", "where", "how", "much", "many",
        "kya", "kaun", "kab", "kaise", "kitna", "kitni", "kitne", "batao", "bataiye",
        "gst", "gstr", "hsn", "sac", "itc", "tax", "score", "payscore", "loan", "scheme",
        "schemes", "mudra", "pmegp", "cgtmse", "forecast", "predict", "crunch", "festival",
        "liquidity", "mandi", "rate", "bhav", "price", "sku", "fefo", "expiry", "stock",
        "inventory", "ifsc", "bank", "branch", "fx", "forex", "usd", "sgd", "eur", "inr",
        "dollar", "exchange", "agent", "agents", "heartbeat", "approval", "approvals",
        "anomaly", "anomalies", "fraud", "watchdog", "audit", "suspicious", "scam",
        "error", "npci", "dispute", "bandit", "thompson", "strategy", "aushadhi", "medicine",
        "railmadad", "kisan", "mcp", "tools", "briefing", "morning", "help", "hello", "namaste",
        "bill", "bills", "invoice", "saman", "goods", "dukaan", "shop", "staff", "salary",
        "customer", "customers", "grahak", "supplier", "vendor", "debtors", "debtor",
        "owes", "owed", "defaulter", "defaulters", "for", "from", "to", "by", "via", "with",
        "on", "in", "at", "of", "and", "or", "aur", "plz", "please", "code", "meaning",
        "basmati", "grade", "kg", "kilo", "litre", "liter", "pkt", "packet", "wholesale",
        "आज", "कल", "अभी", "रुपये", "रुपए", "उधार", "में", "से", "बिल", "हिसाब", "कितना",
        *HINDI_UNITS.keys(), *HINDI_MULTIPLIERS.keys(), *FRACTIONAL_PREFIXES.keys(),
        *HSN_MAP.keys(),
        "liya", "liye", "diya", "diye", "mila", "mile", "mili", "becha", "bechi",
        "kharida", "khareed", "bhara", "kiya", "kiye", "jama", "wapas", "aaya", "banao",
        "लिया", "दिया", "दिए", "मिला", "मिले", "बेचा", "खरीदा", "किया", "जमा", "वापस",
    }

    # Priority 1: Explicit Hinglish / Devanagari customer-title or postposition markers
    for priority_set in (
        {"ji", "bhai", "store", "traders", "textiles", "mart", "emporium", "जी", "भाई", "स्टोर", "ट्रेडर्स"},
        {"ne", "ने"},
        set(NAME_INDICATORS),
    ):
        for i, word in enumerate(words):
            wl = word.lower()
            if wl in priority_set and i > 0:
                if wl in ("ji", "bhai", "store", "traders", "textiles", "mart", "emporium", "जी", "भाई", "स्टोर", "ट्रेडर्स"):
                    start = max(0, i - 2)
                    parts = [w for w in words[start : i + 1] if w.lower() not in skip and not w.isdigit()]
                else:
                    start = max(0, i - 2)
                    parts = [w for w in words[start:i] if w.lower() not in skip and not w.isdigit()]
                if parts:
                    return " ".join(parts).strip().title()

    # Priority 2: English prepositional party target ("to Patel Kirana", "from Sharma Ji", "for Gupta Mart")
    stop_after = {"for", "via", "by", "on", "in", "at", "with", "of", "rs", "inr", "rupees"}
    for i, word in enumerate(words):
        if word.lower() in ("to", "from", "for") and i + 1 < len(words):
            parts: list[str] = []
            for j in range(i + 1, min(len(words), i + 4)):
                cand = words[j]
                cl = cand.lower()
                if cl in stop_after or cl in skip or cand[0].isdigit() or re.match(r"^[A-Z]{4}0", cand):
                    break
                if cand[0].isupper() or cl in ("ji", "bhai", "store", "traders", "textiles", "mart"):
                    parts.append(cand)
                else:
                    break
            if parts:
                return " ".join(parts).strip().title()

    # Priority 3: Standalone proper capitalized entities not in skip set
    for idx, w in enumerate(words):
        if (
            w
            and w[0].isupper()
            and w.lower() not in skip
            and not w.isdigit()
            and len(w) > 2
            and not re.match(r"^[A-Z]{4}0[A-Z0-9]{6}$", w)
        ):
            if idx + 1 < len(words) and words[idx + 1][0].isupper() and words[idx + 1].lower() not in skip:
                return f"{w} {words[idx + 1]}".title()
            return w.title()

    return "Store Expense" if entry_type == "expense" else "Walk-in Customer"


def extract_items_and_hsn(text: str, entry_type: str) -> tuple[str, str, float]:
    """Identify kirana/SMB items using boundary-safe matching and map to HSN + GST rate."""
    t = text.lower()
    matched = [k for k in HSN_MAP if _has_term(t, k)]
    if matched:
        # Pick highest tax-impact item first
        best = max(matched, key=lambda k: HSN_MAP[k][1])
        hsn, rate = HSN_MAP[best]
        return ", ".join(dict.fromkeys(m.title() for m in matched)), hsn, rate
    if entry_type == "expense":
        return "Store Operations", "9986", 5.0
    if entry_type == "payment":
        return "Udhaar Settlement", "9971", 0.0
    return "Kirana Goods", "2106", 5.0


def _is_explicit_question(text: str, t: str) -> bool:
    if "?" in text:
        return True
    # Explicit transaction verbs (without math/conversion) keep ledger classification
    has_ledger_verb = any(
        _has_term(t, w)
        for w in (
            "udhaar diya", "udhar diya", "udhaar liya", "becha", "bikri", "kharida",
            "jama kiya", "jama kiye", "paid me", "sold", "expense", "kharcha", "rent diya",
        )
    )
    # Math expressions & calculator/conversion formulas are always queries
    if re.search(r"\d\s*[+\-*/×÷^]\s*\d", text) or re.search(
        r"\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?\s+(?:percent|pratishat)\b|\b(?:emi|margin|markup|square root|compound interest|simple interest)\b",
        t,
    ):
        return True
    if re.search(
        r"\b(?:usd|dollars?|sgd|eur|euros?|gbp|pounds?|inr|rupees?)\s+(?:to|in|into)\s+(?:usd|dollars?|sgd|eur|euros?|gbp|pounds?|inr|rupees?)\b",
        t,
    ) or re.search(r"\b(?:km|miles?|kg|pounds?|celsius|fahrenheit|lakh|crore|million)\s+(?:to|in|into)\b", t):
        return True

    q_starters = (
        "what ", "what's ", "whats ", "who ", "who's ", "whos ", "which ", "when ", "when's ",
        "where ", "where's ", "how ", "how's ", "why ", "can you ", "could you ", "would you ",
        "will you ", "are you ", "do you ", "is ", "was ", "were ", "should ",
        "list ", "show ", "tell ", "check ", "verify ", "explain ", "find ", "search ",
        "calculate ", "compute ", "convert ", "solve ", "define ", "compare ", "translate ",
        "suggest ", "recommend ", "summarize ", "advise ", "give me ", "write ", "draft ",
        "kya ", "kaun ", "kab ", "kaise ", "kitna ", "kitni ", "kitne ", "mera ",
        "batao", "namaste", "hello", "hi ", "hey", "help", "good morning", "good afternoon",
        "good evening", "good night", "thank", "thanks", "shukriya", "dhanyawad",
        "vanakkam", "namaskaram", "nomoshkar", "namaskar", "kem cho", "sat sri akal",
        "bonjour", "hola", "konnichiwa", "salam", "assalam", "ni hao",
        "aaj ", "आज ", "किसका ", "क्या ", "कैसा ", "मेरा ",
    )
    if any(t.startswith(p) or t == p.strip() for p in q_starters) and not has_ledger_verb:
        return True
    domain_only = (
        "gstr", "payscore", "score", "scheme", "schemes", "mudra", "pmegp", "cgtmse",
        "forecast", "predict", "projection", "crunch", "festival", "mandi", "ifsc",
        "forex", "usd", "sgd", "eur", "agent", "agents", "heartbeat", "approval", "approvals",
        "anomaly", "anomalies", "fraud", "watchdog", "audit", "scam", "u19", "u30", "u69",
        "upi error", "npci", "dispute", "bandit", "thompson", "aushadhi", "railmadad",
        "kisan", "mcp", "briefing", "defaulter", "defaulters", "owes", "joke", "motivate",
        "inspire", "quote", "working capital", "break even", "fefo", "fifo", "inflation",
    )
    return any(_has_term(t, d) for d in domain_only) or bool(re.search(r"\b[A-Z]{4}0[A-Z0-9]{6}\b", text.upper()))


def detect_intent(text: str) -> str:
    """Boundary-safe intent classifier across business transactions and intelligence queries."""
    t = text.lower().strip()
    has_invoice = any(_has_term(t, w) for w in INVOICE_PHRASES)
    has_refund = any(_has_term(t, w) for w in REFUND_PHRASES)
    has_remind = any(_has_term(t, w) for w in REMIND_WORDS)

    if has_remind and not _is_explicit_question(text, t):
        return "remind"
    if _is_explicit_question(text, t):
        # Allow explicit "Create tax invoice..." / "Bill banao..." commands with an amount
        if (has_invoice or has_refund) and (parse_indian_amount(text) or 0) > 0:
            return "refund" if has_refund else "invoice"
        return "query"
    if has_refund:
        return "refund"
    if has_invoice:
        return "invoice"
    if any(_has_term(t, w) for w in QUERY_WORDS):
        return "query"
    if any(_has_term(t, w) for w in EXPENSE_WORDS):
        return "expense"
    if any(_has_term(t, w) for w in PAYMENT_WORDS) or (
        _has_term(t, "paid") and not any(_has_term(t, w) for w in ("rent", "electricity", "bill", "salary", "stock"))
    ):
        return "payment"
    if any(_has_term(t, w) for w in CREDIT_WORDS):
        return "credit"
    if any(_has_term(t, w) for w in SALE_WORDS):
        return "sale"
    if parse_indian_amount(text):
        return "credit"
    return "query"


def fallback_parse(text: str) -> dict:
    """Zero-key deterministic parser for single-clause Hindi/English/Hinglish speech."""
    t0 = time.perf_counter()
    intent = detect_intent(text)
    latency_ms = max(4, int((time.perf_counter() - t0) * 1000))

    if intent == "remind":
        return {
            "type": "remind",
            "customer_name": extract_name(text, "credit"),
            "confidence": 0.91,
            "engine": "Hinglish NLU (Zero-Key)",
            "latency_ms": latency_ms,
            "raw_text": text,
        }

    if intent == "query":
        q_name = extract_name(text, "query")
        if q_name == "Walk-in Customer":
            q_name = None
        t_low = text.lower()
        q_type = "customer_balance" if q_name else (
            "gst_liability" if any(_has_term(t_low, w) for w in ("gst", "gstr", "itc", "tax")) else (
                "profit" if any(_has_term(t_low, w) for w in ("profit", "munafa", "मुनाफा")) else "summary"
            )
        )
        return {
            "type": "query",
            "query_type": q_type,
            "customer_name": q_name,
            "confidence": 0.89,
            "engine": "Hinglish NLU (Zero-Key)",
            "latency_ms": latency_ms,
            "raw_text": text,
        }

    amount = parse_indian_amount(text) or 0.0
    name = extract_name(text, intent)
    items, hsn_code, gst_rate = extract_items_and_hsn(text, intent)
    payment_mode = extract_payment_mode(text, intent)

    paid = 0.0
    due = 0.0
    if intent in ("sale", "payment", "expense", "invoice", "refund"):
        paid = amount
    else:  # credit / udhaar
        nums = [float(n) for n in re.findall(r"\b\d+(?:\.\d+)?\b", _normalize_text(text))]
        significant = sorted([n for n in nums if n >= 10], reverse=True)
        if len(significant) >= 2 and any(_has_term(text.lower(), w) for w in ("jama", "paid", "diya", "mila")):
            amount = significant[0]
            paid = significant[1]
        due = max(0.0, amount - paid)

    return {
        "type": intent,
        "customer_name": name,
        "item_description": items,
        "total_amount": amount,
        "paid_amount": paid,
        "due_amount": due,
        "payment_mode": payment_mode,
        "hsn_code": hsn_code,
        "gst_rate": gst_rate,
        "confidence": 0.92,
        "engine": "Hinglish NLU (Zero-Key)",
        "latency_ms": latency_ms,
        "raw_text": text,
    }


def split_voice_clauses(text: str) -> list[str]:
    """Split multi-command spoken utterances (e.g. '... aur ...') into atomic transaction clauses."""
    t_low = text.lower().strip()
    if _is_explicit_question(text, t_low):
        return [text]
    parts = [p.strip() for p in re.split(r"\s*(?:;|,(?=\s*[A-Za-z\u0900-\u097F])|\baur\b|\band\b|\bphir\b|और)\s*", text, flags=re.I) if p.strip()]
    if len(parts) <= 1:
        return [text]

    # Only treat as multi-command batch if >= 2 clauses independently contain an amount or distinct verb
    actionable = [p for p in parts if (parse_indian_amount(p) or 0) > 0]
    if len(actionable) >= 2:
        return actionable
    return [text]


class ParsedVoiceSchema(BaseModel):
    """Strict validation schema clamping LLM/fallback parsed fields safely."""

    type: Literal["credit", "payment", "sale", "expense", "invoice", "refund", "remind", "query"] = "credit"
    customer_name: Optional[str] = "Walk-in Customer"
    item_description: str = "Kirana Goods"
    total_amount: float = Field(default=0.0, ge=0.0)
    paid_amount: float = Field(default=0.0, ge=0.0)
    due_amount: float = Field(default=0.0, ge=0.0)
    payment_mode: Literal["cash", "upi", "credit"] = "cash"
    hsn_code: str = "2106"
    gst_rate: float = 5.0
    query_type: Optional[str] = None
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    engine: str = "Hinglish NLU (Zero-Key)"
    latency_ms: int = 8
    raw_text: str = ""


_AADHAAR_RE = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.I)


def sanitize_voice_input(text: str) -> str:
    """Strip prompt-injection delimiters (<| |>) and mask accidental Aadhaar/PAN PII."""
    cleaned = (text or "").replace("<|", " ").replace("|>", " ")
    cleaned = _AADHAAR_RE.sub("[AADHAAR REDACTED]", cleaned)
    cleaned = _PAN_RE.sub("[PAN REDACTED]", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _sanitize_parsed(raw_dict: dict, raw_text: str) -> dict:
    safe_raw = sanitize_voice_input(raw_text)
    clean = {
        "type": raw_dict.get("type") if raw_dict.get("type") in {"credit", "payment", "sale", "expense", "invoice", "refund", "remind", "query"} else "credit",
        "customer_name": (raw_dict.get("customer_name") or ("Walk-in Customer" if raw_dict.get("type") != "query" else None)),
        "item_description": sanitize_voice_input(str(raw_dict.get("item_description") or "Kirana Goods"))[:120] or "Kirana Goods",
        "total_amount": max(0.0, float(raw_dict.get("total_amount") or 0.0)),
        "paid_amount": max(0.0, float(raw_dict.get("paid_amount") or 0.0)),
        "due_amount": max(0.0, float(raw_dict.get("due_amount") or 0.0)),
        "payment_mode": raw_dict.get("payment_mode") if raw_dict.get("payment_mode") in {"cash", "upi", "credit"} else "cash",
        "hsn_code": str(raw_dict.get("hsn_code") or "2106")[:12],
        "gst_rate": float(raw_dict.get("gst_rate") if raw_dict.get("gst_rate") in {0, 5, 12, 18, 0.0, 5.0, 12.0, 18.0} else 5.0),
        "query_type": raw_dict.get("query_type"),
        "confidence": min(1.0, max(0.0, float(raw_dict.get("confidence") or 0.85))),
        "engine": str(raw_dict.get("engine") or "Hinglish NLU (Zero-Key)"),
        "latency_ms": max(1, int(raw_dict.get("latency_ms") or 8)),
        "raw_text": safe_raw,
    }
    if clean["type"] == "credit":
        clean["paid_amount"] = min(clean["paid_amount"], clean["total_amount"])
        clean["due_amount"] = max(0.0, clean["total_amount"] - clean["paid_amount"])
    return ParsedVoiceSchema(**clean).model_dump()


async def llm_parse(text: str) -> dict:
    """Use Groq Llama-3.3-70b if GROQ_API_KEY is present, else deterministic Hinglish NLU."""
    text = sanitize_voice_input(text)
    if not GROQ_API_KEY:
        return _sanitize_parsed(fallback_parse(text), text)

    t0 = time.perf_counter()
    system_prompt = """You are the voice NLU brain for VoiceKhata (Indian Kirana/SMB CFO).
Extract structured JSON from Hindi/English/Hinglish voice input.
Return ONLY valid JSON:
{
  "type": "credit" | "payment" | "sale" | "expense" | "invoice" | "refund" | "remind" | "query",
  "customer_name": "string",
  "item_description": "string",
  "total_amount": number,
  "paid_amount": number,
  "due_amount": number,
  "payment_mode": "cash" | "upi" | "credit",
  "hsn_code": "4-digit string e.g. 5407 or 2106",
  "gst_rate": 0 | 5 | 12 | 18,
  "confidence": 0.0 to 1.0
}"""

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {GROQ_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": GROQ_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": text},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 300,
                    "response_format": {"type": "json_object"},
                },
            )
            resp.raise_for_status()
            parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
            parsed["engine"] = f"Groq {GROQ_MODEL}"
            parsed["latency_ms"] = int((time.perf_counter() - t0) * 1000)
            return _sanitize_parsed(parsed, text)
    except Exception as exc:
        print(f"Groq parse fallback triggered: {exc}")
        return _sanitize_parsed(fallback_parse(text), text)


async def parse_voice_clauses(text: str) -> list[dict]:
    """Parse either a single utterance or a multi-command breath into sanitized action dicts."""
    clauses = split_voice_clauses(text)
    if len(clauses) == 1:
        return [await llm_parse(clauses[0])]
    return [_sanitize_parsed(fallback_parse(c), c) for c in clauses]


async def generate_voice_response(entry: dict, language: str = "hi-IN", stats: Optional[dict] = None) -> str:
    """Generate natural Hinglish TTS confirmation."""
    t = entry.get("type", "credit")

    if t == "query":
        if stats:
            q_name = entry.get("customer_name")
            if q_name:
                for d in stats.get("top_debtors", []):
                    if q_name.lower() in d["name"].lower() or d["name"].lower() in q_name.lower():
                        return f"{d['name']} par {int(d['due'])} rupay udhaar baaki hai."
                return f"{q_name} par koi udhaar baaki nahi hai."
            if entry.get("query_type") == "profit":
                return f"Aaj aapka net munafa {int(stats.get('net_profit_today', 0))} rupay raha."
            return (
                f"Aaj kul bikri {int(stats.get('total_sales_today', 0))} rupay hui, "
                f"kharcha {int(stats.get('total_expense_today', 0))} rupay, "
                f"aur pending udhaar {int(stats.get('total_outstanding', 0))} rupay hai."
            )
        return "Aapka aaj ka poora hisaab dashboard par dikh raha hai."

    if t == "remind":
        return "Overdue customers ke liye WhatsApp payment reminder queue ho gaya hai. Approval panel se bhej dein."

    name = entry.get("customer_name") or "Customer"
    total = int(entry.get("total_amount", 0))
    paid = int(entry.get("paid_amount", 0))
    due = int(entry.get("due_amount", 0))
    items = entry.get("item_description", "saman")
    mode = str(entry.get("payment_mode", "cash")).upper()

    if t == "payment":
        return f"{name} ne {paid} rupay jama kiye. Udhaar update ho gaya, shukriya!"
    if t == "expense":
        return f"{total} rupay {items} kharcha mein note ho gaya. GST ITC bhi tag kar diya."
    if t == "invoice":
        return f"{name} ke liye {total} rupay ka GST bill taiyaar ho gaya. Print ya WhatsApp kar sakte hain."
    if t == "refund":
        return f"{name} ka {total} rupay refund adjust kar diya gaya hai."
    if t == "sale":
        return f"{name} se {total} rupay {mode} bikri note ho gayi. Dashboard update ho gaya."
    if due > 0:
        return f"{name} ka {total} rupay ka {items} likha gaya. {due} rupay udhaar baaki hai."
    return f"{name} ka {total} rupay ka hisaab note ho gaya."
