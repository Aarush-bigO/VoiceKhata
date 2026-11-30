# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability, PII leak, or injection issue in VoiceKhata, please report it privately to:

- **Maintainer:** Aarush Bharti ([aarushbharti2005@gmail.com](mailto:aarushbharti2005@gmail.com))

Please do **not** open public GitHub issues for sensitive security reports.

## Built-In Privacy & Safety Safeguards

- **PII Scrubbing:** Incoming voice commands and bill scans pass through regex redaction (`normalizer.py`) to mask Aadhaar numbers, PAN IDs, and unapproved contact details before external fallback logging.
- **Safe Math Execution:** Arithmetic & EMI expressions use strict Python AST parsing (`universal_brain.py`), never raw `eval()`.
- **Human-in-the-Loop Financial Gates:** High-value credit reminders and multi-entry voice batches require explicit shopkeeper confirmation before persistence or outbound WhatsApp links.
- **Zero-Secret Architecture:** Runs 100% locally with no hardcoded credentials or mandatory external API tokens.
