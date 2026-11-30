# Contributing to VoiceKhata

Contributions to **VoiceKhata · बोल हिसाब** are warmly welcomed!

## Local Development Workflow

1. **Fork & Clone:**
   ```bash
   git clone https://github.com/Aarush-bigO/VoiceKhata.git
   cd VoiceKhata
   ```
2. **Backend Setup (`:8000`):**
   ```bash
   cd backend
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   pytest tests/ -v
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
3. **Frontend Setup (`:3000`):**
   ```bash
   cd frontend
   npm ci
   npm run build && npm run dev
   ```

## Pull Request Checklist

- All `pytest tests/` pass cleanly in zero-key mode (`GROQ_API_KEY` unset).
- `cd frontend && npm run build` succeeds without TypeScript or Next.js errors.
- No secrets, API keys, or customer PII are committed anywhere in git history.
- Any new endpoint or architectural change updates [`docs/API_SPECIFICATION.md`](./docs/API_SPECIFICATION.md) or adds an ADR under [`docs/adr/`](./docs/adr/).
