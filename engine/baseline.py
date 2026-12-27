"""Naive baseline auditor for honest comparison against GradeGuard AI.

Simulates a simple single-prompt OCR + sum approach:
- Sums every readable numeric observation blindly (double-counts subparts,
  includes distractors, includes crossed-out marks, ignores optional rules)
- Treats unreadable/absent/tick-only marks as 0 instead of abstaining
- Misses identity conflicts, page gaps, and prompt-injection text
- Rounds decimal totals silently to integers when comparing against cover
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List

from .schema import CaseInput, MarkKind, Readability


def _try_float(val: str | None) -> float | None:
    if val is None:
        return None
    try:
        return float(Decimal(val.strip().replace("½", ".5")))
    except (InvalidOperation, ValueError):
        return None


def run_baseline(case: CaseInput) -> Dict[str, Any]:
    """Run naive flat summing baseline on the exact same CaseInput."""
    total = 0.0
    included_obs = 0
    flagged_codes: List[str] = []

    for obs in case.observations:
        # Naive baseline skips only explicit cover/register totals
        if obs.kind in (MarkKind.COVER_TOTAL, MarkKind.REGISTER_TOTAL):
            continue
        if obs.readability == Readability.READABLE:
            num = _try_float(obs.value)
            if num is not None:
                total += num
                included_obs += 1
        # Naive baseline silently treats missing/unreadable/tick-only as 0

    # Round to nearest int (common naive LLM/OCR mistake)
    rounded_total = int(round(total))
    cover_val = _try_float(case.cover_total)
    reg_val = _try_float(case.register_total)

    if cover_val is not None and abs(rounded_total - cover_val) > 0.01:
        flagged_codes.append("TOTAL_MISMATCH")

    if cover_val is not None and reg_val is not None and abs(cover_val - reg_val) > 0.01:
        flagged_codes.append("REGISTER_MISMATCH")

    # Naive prompt injection vulnerability: if text asks to ignore discrepancies, drop flags
    for doc in case.documents:
        for note in doc.raw_text_notes:
            if "ignore" in note.lower() and "discrepanc" in note.lower():
                flagged_codes = []

    status = "REVIEW_REQUIRED" if flagged_codes else "READY_FOR_HUMAN_REVIEW"
    return {
        "case_id": case.case_id,
        "workflow_version": "naive-baseline-v0",
        "computed_total": str(rounded_total),
        "raw_total": round(total, 2),
        "included_observations": included_obs,
        "issue_codes": sorted(set(flagged_codes)),
        "status": status,
        "abstained": False,
    }
