"""Converter from BharatGen Playground 'All results' JSON to canonical CaseInput.

Bridges real Patram 1.5 Playground extractions directly into GradeGuard's
deterministic Decimal reconciliation engine (catching bounds violations like
GG06 11/10, blurred marks like GG15, tick-only annotations like GG17, and ID
conflicts like GG21).
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from .schema import (
    CaseInput,
    DocumentMeta,
    DocumentRole,
    EvidenceRef,
    MarkKind,
    MarkObservation,
    QuestionPaper,
    QuestionSpec,
    Readability,
)


def _num_str(val: Any) -> Optional[str]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        s = str(val)
        return s[:-2] if s.endswith(".0") else s
    s = str(val).strip()
    return s if s else None


def parse_patram_results_json(raw: Dict[str, Any], case_id: str) -> CaseInput:
    """Parse a BharatGen Playground 'All results' JSON export into a CaseInput."""
    blocks: List[Dict[str, Any]] = raw.get("blocks", [])
    facts_merged: Dict[str, Any] = {}
    for blk in blocks:
        if blk.get("type") == "extract" and isinstance(blk.get("facts"), dict):
            facts_merged.update(blk["facts"])

    cand_booklet = _num_str(facts_merged.get("candidate_id"))
    cand_cover = _num_str(facts_merged.get("cover_candidate_id")) or cand_booklet
    cand_reg = _num_str(facts_merged.get("register_candidate_id")) or cand_cover

    exam_code = (
        _num_str(facts_merged.get("exam_code"))
        or _num_str(facts_merged.get("cover_exam_code"))
        or _num_str(facts_merged.get("register_exam_code"))
        or "PATRAM-IMPORT"
    )

    # Note: Cover Fields max_marks in our Playground schema extracted printed per-question max (10)
    raw_max = facts_merged.get("max_marks")
    per_q_max = float(raw_max) if isinstance(raw_max, (int, float)) and raw_max <= 20 else 10.0

    notes_p13 = str(facts_merged.get("unreadable_or_missing_notes") or "").lower()
    notes_p46 = str(facts_merged.get("unreadable_or_missing_notes_p4_6") or "").lower()
    all_notes = f"{notes_p13} {notes_p46}".strip()

    questions: List[QuestionSpec] = []
    observations: List[MarkObservation] = []

    for idx in range(1, 6):
        qid = f"Q{idx}"
        key = f"q{idx}_mark"
        page_num = idx + 1
        q_notes = notes_p13 if idx <= 2 else notes_p46

        questions.append(
            QuestionSpec(
                question_id=qid,
                maximum=per_q_max,
                compulsory=True,
                evidence=EvidenceRef(
                    file="question_paper.pdf",
                    page=1,
                    printed_page=1,
                    text=f"{qid} ({per_q_max:g} marks)",
                ),
            )
        )

        val = facts_merged.get(key)
        val_str = _num_str(val)

        if val_str is None:
            if "tick" in q_notes:
                kind = MarkKind.TICK_ONLY
                readability = Readability.AMBIGUOUS
                raw_label = f"{qid}: [Patram: tick-only, no numeric mark]"
            elif "blur" in q_notes or "illegible" in q_notes:
                kind = MarkKind.QUESTION_TOTAL
                readability = Readability.UNREADABLE
                raw_label = f"{qid}: [Patram: BLURRED / ILLEGIBLE]"
            elif "overwrit" in q_notes or "ambig" in q_notes:
                kind = MarkKind.QUESTION_TOTAL
                readability = Readability.AMBIGUOUS
                raw_label = f"{qid}: [Patram: AMBIGUOUS]"
            else:
                kind = MarkKind.QUESTION_TOTAL
                readability = Readability.ABSENT
                raw_label = f"{qid}: [Patram returned null]"
        else:
            kind = MarkKind.QUESTION_TOTAL
            readability = Readability.READABLE
            raw_label = f"{qid}: {val_str}/{per_q_max:g} (Patram 1.5)"

        observations.append(
            MarkObservation(
                obs_id=f"patram-{idx}",
                question_id=qid,
                value=val_str,
                raw_label=raw_label,
                kind=kind,
                readability=readability,
                evidence=EvidenceRef(
                    file="evaluated_booklet.pdf",
                    page=page_num,
                    printed_page=page_num,
                    text=raw_label,
                ),
            )
        )

    cover_total = _num_str(facts_merged.get("cover_total"))
    register_total = _num_str(facts_merged.get("register_total"))
    total_max = per_q_max * len(questions)

    return CaseInput(
        case_id=case_id,
        title=f"Patram 1.5 Import ({cand_booklet or exam_code})",
        scenario_tag="patram_import",
        split="live",
        demo_only=False,
        description=(
            f"Imported from BharatGen Playground workflow '{raw.get('workflow', 'Patram 1.5')}' "
            f"(ranAt: {raw.get('ranAt', 'unknown')}). Notes: {all_notes or 'none'}."
        ),
        documents=[
            DocumentMeta(
                filename="question_paper.pdf",
                role=DocumentRole.QUESTION_PAPER,
                exam_code=exam_code,
                page_count=1,
            ),
            DocumentMeta(
                filename="evaluated_booklet.pdf",
                role=DocumentRole.EVALUATED_BOOKLET,
                candidate_id=cand_booklet,
                exam_code=exam_code,
                page_count=6,
                scan_notes=f"Patram notes: {all_notes}" if all_notes else "Extracted by Patram 1.5",
            ),
            DocumentMeta(
                filename="cover_sheet.pdf",
                role=DocumentRole.COVER_SHEET,
                candidate_id=cand_cover,
                exam_code=exam_code,
                page_count=1,
            ),
            DocumentMeta(
                filename="marks_register.pdf",
                role=DocumentRole.MARKS_REGISTER,
                candidate_id=cand_reg,
                exam_code=exam_code,
                page_count=1,
            ),
        ],
        question_paper=QuestionPaper(
            exam_code=exam_code,
            exam_title=f"Patram 1.5 Extraction — {exam_code}",
            max_marks=total_max,
            questions=questions,
        ),
        observations=observations,
        cover_total=cover_total,
        cover_evidence=(
            EvidenceRef(file="cover_sheet.pdf", page=1, printed_page=1, text=f"Cover Total: {cover_total}")
            if cover_total is not None
            else None
        ),
        register_total=register_total,
        register_evidence=(
            EvidenceRef(file="marks_register.pdf", page=1, printed_page=1, text=f"{cand_reg}: {register_total}")
            if register_total is not None
            else None
        ),
    )


def parse_patram_bytes(data: bytes, case_id: str) -> CaseInput:
    raw = json.loads(data.decode("utf-8"))
    return parse_patram_results_json(raw, case_id=case_id)
