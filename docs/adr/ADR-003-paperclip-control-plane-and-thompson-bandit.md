# ADR-003: Paperclip 5-Agent Control Plane & Persistent Thompson Sampling Bandit

- **Status:** Accepted  
- **Context:** Autonomous AI agents in financial bookkeeping create trust risks if they spam credit reminders without merchant consent, fail silently on anomalous ledger entries, or burn unbounded compute budgets.  
- **Decision:**  
  1. Model VoiceKhata's multi-agent system using a **Paperclip Control Plane** (`AgentProfile` & `AgentActionLog` in `backend/database.py`) across 5 specialized agents (`Muneem Voice`, `Udhaar Collector`, `GST Autopilot`, `Cashflow Forecaster`, `Muneem Watchdog`) with explicit reporting hierarchy, hard monthly unit caps (`units_used` vs. `monthly_budget_units`), pause/resume controls, heartbeat triggers, and mandatory owner Approve/Dismiss gates before sending external reminders or committing ambiguous batch actions.  
  2. Guard every ledger write with `check_entry_anomalies()` in `backend/watchdog.py` (60-minute duplicate detection, Z-score spike alerts, odd-hour & credit concentration flags).  
  3. Optimize *Udhaar* reminder tone, channel, and timing using a persistent Beta-Bernoulli **Thompson Sampling Bandit** (`ThompsonSamplingCollector` in `backend/thompson_sampler.py`), persisting posterior weights in SQLite `kv_state` across restarts.  
- **Consequences:** Shopkeepers stay 100% in control of outbound WhatsApp/UPI communication and erroneous entries while collection reminders continuously adapt to each debtor's responsiveness.
