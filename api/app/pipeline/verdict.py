"""The final verdict: decision table V in docs/RULES.md.

    V1  any high-risk signal                 -> high_risk
    V2  otherwise, anything missing/unclear  -> could_not_verify
    V3  otherwise                            -> verified

Verified therefore requires: licence matched by number and active, cost
within a verified legal limit, no route rule hit, wording not in the high
band, and every row used able to support a positive result.
"""
from __future__ import annotations

from .tools import StepResult

DECISION_TABLE_VERSION = "V-1"


def decide(steps: list[StepResult]) -> dict:
    signals = [s for st in steps for s in st.signals if s.get("severity") == "high"]
    missing = [m for st in steps for m in st.missing]
    if signals:
        state, rule = "high_risk", "V1"
    elif missing:
        state, rule = "could_not_verify", "V2"
    else:
        state, rule = "verified", "V3"
    return {"state": state, "rule": rule, "decisionTable": DECISION_TABLE_VERSION,
            "signalCount": len(signals), "missingCount": len(missing)}
