"""Pre-execution activation safety probe (OpenAI SkyDive / regulated CUA pattern).

Intercepts high-risk or irreversible UI actions (financial transfers, deletions,
bulk edits, credential changes) right inside execute() so a fast concurrent
agent never executes a destructive click without explicit confirmation.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from .engine import ActionCommand


class RiskLevel(str, Enum):
    LOW = "low"
    HIGH = "high"


@dataclass(frozen=True)
class ProbeDecision:
    """Result of checking a candidate ActionCommand before execution."""

    allowed: bool
    risk: RiskLevel
    reason: str
    requires_confirmation: bool = False


class SafetyProbe:
    """Deterministic synchronous gate evaluated right before execute() dispatches."""

    DEFAULT_HIGH_RISK_TOKENS: tuple[str, ...] = (
        "delete",
        "wipe",
        "drop",
        "transfer",
        "pay",
        "upi",
        "withdraw",
        "send_message",
        "confirm_payment",
        "submit_payment",
    )

    def __init__(self, high_risk_tokens: tuple[str, ...] | None = None) -> None:
        self.high_risk_tokens = high_risk_tokens or self.DEFAULT_HIGH_RISK_TOKENS

    def evaluate(self, cmd: ActionCommand, confirmed_intent: bool = False) -> ProbeDecision:
        """Inspect command action and target element ref; fail closed on high risk."""
        haystack = f"{cmd.action} {cmd.source_ref}".lower()
        matched = next((tok for tok in self.high_risk_tokens if tok in haystack), None)
        if matched is None:
            return ProbeDecision(allowed=True, risk=RiskLevel.LOW, reason="safe_action")
        if confirmed_intent:
            return ProbeDecision(
                allowed=True,
                risk=RiskLevel.HIGH,
                reason=f"high_risk_confirmed:{matched}",
                requires_confirmation=False,
            )
        return ProbeDecision(
            allowed=False,
            risk=RiskLevel.HIGH,
            reason=f"blocked_high_risk:{matched}",
            requires_confirmation=True,
        )
