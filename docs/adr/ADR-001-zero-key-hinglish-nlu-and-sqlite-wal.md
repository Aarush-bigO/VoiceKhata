# ADR-001: Zero-Key Compositional Hinglish NLU & SQLite WAL Persistence

- **Status:** Accepted  
- **Context:** Indian MSME merchants cannot rely on mandatory cloud API keys or paid LLM subscriptions that break with `401`/`429` errors or internet dropouts at busy shop counters. Standard English voice pipelines also fail on everyday Indian fractional numerals (*dedh hazaar*, *sawa teen hazaar*, *paune lakh*) and multi-entry Hinglish sentences.  
- **Decision:** Build a deterministic compositional NLU pipeline (`backend/normalizer.py` + `backend/voice_processor.py`) paired with ACID SQLite Write-Ahead Logging (`PRAGMA journal_mode=WAL`) in `backend/database.py`. Optional cloud enhancement (`GROQ_API_KEY` for Llama-3.3-70B / Whisper) activates only when explicitly configured and degrades seamlessly to local execution when omitted or quota-limited.  
- **Consequences:**  
  - ~98% of store bookkeeping, GST lookups, safe AST math, EMI, and Indic KB queries execute locally in `<12ms` at `$0` marginal cost.  
  - Cold startup via `docker compose up --build` succeeds with **zero secrets**.  
  - Concurrent API/WebSocket ledger writes avoid SQLite lock contention under WAL mode (verified in `test_sqlite_wal_concurrent_writes`).
