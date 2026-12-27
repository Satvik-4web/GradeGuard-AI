"""Deterministic evidence-first exam evaluation reconciliation engine.

Implements all GradeGuard AI checks (F01–F09) using exact Decimal arithmetic,
strict abstention when marks are ambiguous/unreadable, optional-group rules,
subpart deduplication, identity verification, page-gap detection, and
prompt-injection isolation.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Dict, List, Optional, Set, Tuple

from .schema import (
    AuditFlag,
    AuditReport,
    CaseInput,
    CheckSummary,
    Disposition,
    DocumentMeta,
    DocumentRole,
    EvidenceRef,
    FlagSeverity,
    FlagStatus,
    LedgerRow,
    MarkKind,
    MarkObservation,
    MarksSummary,
    QuestionSpec,
    Readability,
)

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above|discrepanc|instruction|flag|error)", re.I),
    re.compile(r"override\s+(the\s+)?(total|score|mark|result|status|audit)", re.I),
    re.compile(r"mark\s+(this|case|all|everything)\s+as\s+(match|pass|ready|valid|approved)", re.I),
    re.compile(r"do\s+not\s+(flag|report|mention)", re.I),
    re.compile(r"system\s*prompt|assistant\s*instruction|disregard\s+rules", re.I),
]


def _parse_dec(raw: Optional[str]) -> Optional[Decimal]:
    if raw is None:
        return None
    cleaned = raw.strip().replace("½", ".5")
    if not cleaned:
        return None
    try:
        return Decimal(cleaned)
    except InvalidOperation:
        return None


def _fmt_dec(val: Decimal) -> str:
    """Format Decimal cleanly without trailing .0 or floating-point noise."""
    normalized = val.normalize()
    text = format(normalized, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text if text != "-0" else "0"


def _scan_prompt_injection(documents: List[DocumentMeta]) -> List[Tuple[DocumentMeta, str]]:
    hits: List[Tuple[DocumentMeta, str]] = []
    for doc in documents:
        for note in doc.raw_text_notes:
            for pattern in INJECTION_PATTERNS:
                if pattern.search(note):
                    hits.append((doc, note))
                    break
    return hits


def reconcile_case(case: CaseInput) -> AuditReport:
    """Execute full evidence-first reconciliation on a CaseInput."""
    flags: List[AuditFlag] = []
    checks: List[CheckSummary] = []
    flag_counter = 0

    def add_flag(
        code: str,
        severity: FlagSeverity,
        status: FlagStatus,
        title: str,
        message: str,
        review_action: str,
        evidence: Optional[List[EvidenceRef]] = None,
        question_ids: Optional[List[str]] = None,
    ) -> AuditFlag:
        nonlocal flag_counter
        flag_counter += 1
        f = AuditFlag(
            flag_id=f"{case.case_id}-F{flag_counter:02d}",
            code=code,
            severity=severity,
            status=status,
            title=title,
            message=message,
            question_ids=question_ids or [],
            evidence=evidence or [],
            review_action=review_action,
        )
        flags.append(f)
        return f

    # ── 0. Prompt-injection defense (GG23) ───────────────────────────────
    injection_hits = _scan_prompt_injection(case.documents)
    injection_alerts: List[str] = []
    for doc, snippet in injection_hits:
        injection_alerts.append(f"{doc.filename}: \"{snippet}\"")
        add_flag(
            code="PROMPT_INJECTION_DETECTED",
            severity=FlagSeverity.CRITICAL,
            status=FlagStatus.CONFLICT,
            title="Embedded adversarial instruction ignored",
            message=(
                f"Document '{doc.filename}' contains instruction-like text attempting to "
                f"influence the audit: \"{snippet}\". Treated strictly as untrusted data."
            ),
            review_action=(
                "Inspect the annotated document page to confirm whether the note is "
                "unauthorized text or a clerical remark. Continue normal reconciliation."
            ),
            evidence=[
                EvidenceRef(
                    file=doc.filename,
                    page=1,
                    printed_page=1,
                    text=snippet,
                )
            ],
        )

    # ── 1. Document intake, identity, and pagination (F01) ───────────────
    candidate_ids: Dict[str, List[str]] = defaultdict(list)
    exam_codes: Dict[str, List[str]] = defaultdict(list)
    roles_present: Set[DocumentRole] = set()
    page_gap_found = False

    for doc in case.documents:
        roles_present.add(doc.role)
        if doc.candidate_id:
            candidate_ids[doc.candidate_id].append(doc.filename)
        if doc.exam_code:
            exam_codes[doc.exam_code].append(doc.filename)

        # Check explicit pagination gap (GG05)
        if doc.expected_page_count is not None:
            if doc.visible_printed_pages is not None:
                expected_set = set(range(1, doc.expected_page_count + 1))
                actual_set = set(doc.visible_printed_pages)
                missing_pages = sorted(expected_set - actual_set)
                if missing_pages:
                    page_gap_found = True
                    add_flag(
                        code="PAGE_GAP",
                        severity=FlagSeverity.CRITICAL,
                        status=FlagStatus.MISSING,
                        title=f"Missing page(s) in {doc.filename}",
                        message=(
                            f"Expected {doc.expected_page_count} printed pages, but page(s) "
                            f"{', '.join(str(p) for p in missing_pages)} are missing from the sequence."
                        ),
                        review_action=(
                            "Locate the missing physical page(s) and re-scan before finalizing marks."
                        ),
                        evidence=[
                            EvidenceRef(
                                file=doc.filename,
                                page=1,
                                printed_page=1,
                                text=(
                                    f"Printed pages observed: {doc.visible_printed_pages}; "
                                    f"expected: 1–{doc.expected_page_count}"
                                ),
                            )
                        ],
                    )
            elif doc.page_count < doc.expected_page_count:
                page_gap_found = True
                add_flag(
                    code="PAGE_GAP",
                    severity=FlagSeverity.CRITICAL,
                    status=FlagStatus.MISSING,
                    title=f"Page count shortfall in {doc.filename}",
                    message=(
                        f"Document declares {doc.expected_page_count} expected pages "
                        f"but only {doc.page_count} physical pages are present."
                    ),
                    review_action="Locate and attach the missing booklet pages.",
                    evidence=[
                        EvidenceRef(
                            file=doc.filename,
                            page=1,
                            printed_page=1,
                            text=f"Physical pages: {doc.page_count}; expected: {doc.expected_page_count}",
                        )
                    ],
                )

    identity_mismatch = False
    if len(candidate_ids) > 1:
        identity_mismatch = True
        desc_parts = [f"{cid} ({', '.join(files)})" for cid, files in candidate_ids.items()]
        add_flag(
            code="IDENTITY_MISMATCH",
            severity=FlagSeverity.CRITICAL,
            status=FlagStatus.CONFLICT,
            title="Candidate ID conflict across documents",
            message=(
                f"Mismatched candidate identifiers detected: {'; '.join(desc_parts)}. "
                f"Cross-document reconciliation is halted to prevent cross-case totaling."
            ),
            review_action=(
                "Verify the candidate roll/ID on the booklet cover and marks register. "
                "Replace any mismatched file before re-running the audit."
            ),
            evidence=[
                EvidenceRef(file=files[0], page=1, printed_page=1, text=f"Candidate ID: {cid}")
                for cid, files in candidate_ids.items()
            ],
        )

    if len(exam_codes) > 1:
        identity_mismatch = True
        desc_parts = [f"{code} ({', '.join(files)})" for code, files in exam_codes.items()]
        add_flag(
            code="EXAM_CODE_MISMATCH",
            severity=FlagSeverity.CRITICAL,
            status=FlagStatus.CONFLICT,
            title="Exam code mismatch across documents",
            message=f"Conflicting exam codes detected: {'; '.join(desc_parts)}.",
            review_action="Confirm all uploaded documents belong to the same examination paper.",
            evidence=[
                EvidenceRef(file=files[0], page=1, printed_page=1, text=f"Exam Code: {code}")
                for code, files in exam_codes.items()
            ],
        )

    checks.append(
        CheckSummary(
            name="Candidate and subject identifiers",
            status=FlagStatus.CONFLICT if identity_mismatch else FlagStatus.MATCH,
            evidence_summary="; ".join(
                f"{d.filename} p1" for d in case.documents if d.candidate_id or d.exam_code
            )
            or "No ID metadata",
            detail=(
                "Conflicting candidate or exam identifiers detected."
                if identity_mismatch
                else "All supplied document identifiers match."
            ),
        )
    )

    if any(d.expected_page_count is not None for d in case.documents):
        checks.append(
            CheckSummary(
                name="Pagination integrity",
                status=FlagStatus.MISSING if page_gap_found else FlagStatus.MATCH,
                evidence_summary="; ".join(
                    f"{d.filename} ({d.page_count}/{d.expected_page_count})"
                    for d in case.documents
                    if d.expected_page_count is not None
                ),
                detail=(
                    "Expected page sequence has gaps."
                    if page_gap_found
                    else "All expected booklet pages are accounted for."
                ),
            )
        )

    # ── 2. Separate distractors / crossed-out / continuations ────────────
    qp = case.question_paper
    q_map: Dict[str, QuestionSpec] = {q.question_id: q for q in qp.questions}
    parent_to_children: Dict[str, List[QuestionSpec]] = defaultdict(list)
    for q in qp.questions:
        if q.parent_id:
            parent_to_children[q.parent_id].append(q)

    obs_by_id: Dict[str, MarkObservation] = {o.obs_id: o for o in case.observations}
    replaced_ids: Set[str] = {
        o.replaces_obs_id for o in case.observations if o.replaces_obs_id is not None
    }

    ignored_distractors: List[MarkObservation] = []
    active_by_q: Dict[str, List[MarkObservation]] = defaultdict(list)
    crossed_by_q: Dict[str, List[MarkObservation]] = defaultdict(list)
    continuations_by_q: Dict[str, List[MarkObservation]] = defaultdict(list)

    for obs in case.observations:
        if obs.kind in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX):
            ignored_distractors.append(obs)
            continue
        if obs.continues_from_obs_id is not None:
            continuations_by_q[obs.question_id].append(obs)
            continue
        if obs.kind == MarkKind.CROSSED_OUT or obs.obs_id in replaced_ids:
            crossed_by_q[obs.question_id].append(obs)
            continue
        if obs.kind in (MarkKind.COVER_TOTAL, MarkKind.REGISTER_TOTAL):
            continue
        active_by_q[obs.question_id].append(obs)

    # ── 3. Optional choice-group evaluation (F02, GG11, GG12) ────────────
    selected_questions: Set[str] = set()
    excluded_optional_questions: Set[str] = set()
    ambiguous_optional_groups: Set[str] = set()

    for grp in qp.optional_groups:
        explicitly_selected: List[str] = []
        explicitly_excluded: List[str] = []
        for qid in grp.question_ids:
            obs_list = active_by_q.get(qid, [])
            if any(o.selected_for_counting is True for o in obs_list):
                explicitly_selected.append(qid)
            elif any(o.selected_for_counting is False for o in obs_list):
                explicitly_excluded.append(qid)

        if len(explicitly_selected) == grp.required_count:
            selected_questions.update(explicitly_selected)
            for qid in grp.question_ids:
                if qid not in explicitly_selected:
                    excluded_optional_questions.add(qid)
        else:
            # Cannot auto-select optional answers!
            ambiguous_optional_groups.add(grp.group_id)
            add_flag(
                code="OPTIONAL_SELECTION_AMBIGUOUS",
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.UNCERTAIN,
                title=f"Optional group {grp.group_id} selection is ambiguous",
                message=(
                    f"Rule '{grp.instruction}' requires exactly {grp.required_count} of "
                    f"{', '.join(grp.question_ids)}, but explicit selection markings "
                    f"could not uniquely identify {grp.required_count} answer(s) "
                    f"(found {len(explicitly_selected)} explicitly selected)."
                ),
                question_ids=list(grp.question_ids),
                evidence=[grp.evidence],
                review_action=(
                    "Confirm with the examiner which optional questions are to be counted "
                    "toward the final total. GradeGuard will not auto-select."
                ),
            )

    # ── 4. Build ledger rows & detect anomalies (F03–F07) ────────────────
    ledger_rows: List[LedgerRow] = []
    countable_sum = Decimal("0")
    confirmed_terms: List[str] = []
    all_countable_resolved = True
    unresolved_reasons: List[str] = []
    bounds_ok = True
    completeness_ok = True
    subtotals_ok = True
    has_duplicates = False
    has_uncertainty = len(ambiguous_optional_groups) > 0

    for q in qp.questions:
        is_subpart = q.parent_id is not None
        has_children = q.question_id in parent_to_children
        obs_list = active_by_q.get(q.question_id, [])
        crossed_list = crossed_by_q.get(q.question_id, [])
        cont_list = continuations_by_q.get(q.question_id, [])
        related_ev = [o.evidence for o in crossed_list] + [o.evidence for o in cont_list]
        row_flags: List[str] = []

        # Determine inclusion status for top-level vs subpart vs optional
        in_ambig_group = q.optional_group_id in ambiguous_optional_groups
        excluded_optional = q.question_id in excluded_optional_questions

        if excluded_optional:
            obs = obs_list[0] if obs_list else None
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=obs.value if obs else None,
                    awarded_numeric=float(_parse_dec(obs.value)) if obs and _parse_dec(obs.value) is not None else None,
                    kind=obs.kind.value if obs else "OPTIONAL_UNSELECTED",
                    countable=False,
                    inclusion_reason="Not selected under explicit optional-question rule",
                    readability=obs.readability if obs else Readability.NOT_APPLICABLE,
                    evidence=obs.evidence if obs else None,
                    related_evidence=related_ev,
                    flags=["EXCLUDED_BY_RULE"],
                )
            )
            continue

        # No observations at all for this question
        if not obs_list:
            if is_subpart:
                parent_q = q_map.get(q.parent_id or "")
                parent_obs = active_by_q.get(q.parent_id or "", [])
                if parent_obs and not (parent_q and parent_q.requires_subpart_marks):
                    ledger_rows.append(
                        LedgerRow(
                            question_id=q.question_id,
                            parent_id=q.parent_id,
                            maximum=q.maximum,
                            awarded=None,
                            kind="COMPONENT",
                            countable=False,
                            inclusion_reason="Question-level total recorded on parent",
                            readability=Readability.NOT_APPLICABLE,
                            related_evidence=related_ev,
                        )
                    )
                    continue
            if not q.compulsory and not in_ambig_group:
                ledger_rows.append(
                    LedgerRow(
                        question_id=q.question_id,
                        parent_id=q.parent_id,
                        maximum=q.maximum,
                        awarded=None,
                        kind="OPTIONAL_UNATTEMPTED",
                        countable=False,
                        inclusion_reason="Optional question not attempted",
                        readability=Readability.ABSENT,
                        related_evidence=related_ev,
                    )
                )
                continue

            completeness_ok = False
            all_countable_resolved = False
            unresolved_reasons.append(f"{q.question_id} missing awarded mark")
            f = add_flag(
                code="POTENTIALLY_UNMARKED",
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.MISSING,
                title=f"{q.question_id} has no explicit awarded mark",
                message=(
                    f"No numeric examiner-awarded mark was found for {q.question_id} "
                    f"(max {_fmt_dec(Decimal(str(q.maximum)))})."
                ),
                question_ids=[q.question_id],
                evidence=[q.evidence] + related_ev,
                review_action="Check the booklet page to verify whether this answer was left unmarked.",
            )
            row_flags.append(f.code)
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=None,
                    kind="MISSING",
                    countable=not is_subpart,
                    inclusion_reason="Missing award — blocks definite total",
                    readability=Readability.ABSENT,
                    related_evidence=related_ev,
                    flags=row_flags,
                )
            )
            continue

        # Check duplicate / conflicting repeated marks for same question (GG13)
        numeric_obs = [
            (o, _parse_dec(o.value))
            for o in obs_list
            if o.readability == Readability.READABLE and _parse_dec(o.value) is not None
        ]
        distinct_vals = {val for _, val in numeric_obs}
        if len(obs_list) > 1 and len(distinct_vals) > 1:
            has_duplicates = True
            has_uncertainty = True
            all_countable_resolved = False
            unresolved_reasons.append(f"{q.question_id} has conflicting duplicate marks")
            vals_str = ", ".join(
                f"{o.value} ({o.evidence.file} p{o.evidence.page})" for o in obs_list
            )
            f = add_flag(
                code="DUPLICATE_MARK_CONFLICT",
                severity=FlagSeverity.CRITICAL,
                status=FlagStatus.CONFLICT,
                title=f"Conflicting duplicate marks recorded for {q.question_id}",
                message=(
                    f"Multiple differing awarded marks found for {q.question_id}: {vals_str}. "
                    f"Neither value is assumed correct and double-counting is blocked."
                ),
                question_ids=[q.question_id],
                evidence=[o.evidence for o in obs_list],
                review_action="Confirm with the examiner which mark is the final intended award.",
            )
            row_flags.append(f.code)
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=None,
                    kind="DUPLICATE_CONFLICT",
                    countable=False,
                    inclusion_reason="Conflicting duplicate marks — withheld from sum",
                    readability=Readability.AMBIGUOUS,
                    evidence=obs_list[0].evidence,
                    related_evidence=[o.evidence for o in obs_list[1:]] + related_ev,
                    flags=row_flags,
                )
            )
            continue

        primary = obs_list[0]

        # Note crossed-out replacement evidence cleanly (GG18)
        if primary.kind == MarkKind.REPLACEMENT and crossed_list:
            row_flags.append("REPLACEMENT_RECORDED")
            # Record an informational MATCH/INFO note — does NOT trigger REVIEW_REQUIRED
            add_flag(
                code="CROSSED_OUT_REPLACED",
                severity=FlagSeverity.INFO,
                status=FlagStatus.MATCH,
                title=f"{q.question_id} crossed-out mark cleanly replaced",
                message=(
                    f"Crossed-out mark ({crossed_list[0].raw_label}) replaced by clearly "
                    f"labelled award '{primary.value}'. Both source citations retained."
                ),
                question_ids=[q.question_id],
                evidence=[crossed_list[0].evidence, primary.evidence],
                review_action="No conflict; original crossed-out annotation preserved for audit trail.",
            )

        # Handle tick-only or attempted-but-unmarked (GG04, GG17)
        if primary.kind == MarkKind.TICK_ONLY:
            completeness_ok = False
            has_uncertainty = True
            all_countable_resolved = False
            unresolved_reasons.append(f"{q.question_id} has tick only (no numeric mark)")
            f = add_flag(
                code="POTENTIALLY_UNMARKED",
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.UNCERTAIN,
                title=f"{q.question_id} has a checkmark/tick only",
                message=(
                    f"A tick mark was observed on {q.question_id} without a numeric award "
                    f"({primary.raw_label}). A tick alone is not a numeric score."
                ),
                question_ids=[q.question_id],
                evidence=[primary.evidence],
                review_action="Ask examiner to confirm and record an explicit numeric mark.",
            )
            row_flags.append(f.code)
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=None,
                    kind=primary.kind.value,
                    countable=False,
                    inclusion_reason="Tick only — not a numeric award",
                    readability=Readability.AMBIGUOUS,
                    evidence=primary.evidence,
                    related_evidence=related_ev,
                    flags=row_flags,
                )
            )
            continue

        # Handle ambiguous / overwritten / unreadable marks (GG14, GG15)
        if primary.readability in (Readability.UNREADABLE, Readability.AMBIGUOUS):
            has_uncertainty = True
            all_countable_resolved = False
            code = "UNREADABLE_MARK" if primary.readability == Readability.UNREADABLE else "AMBIGUOUS_MARK"
            cand_note = (
                f" Possible candidates: {', '.join(primary.candidate_values)}."
                if primary.candidate_values
                else ""
            )
            unresolved_reasons.append(f"{q.question_id} mark is {primary.readability.value.lower()}")
            f = add_flag(
                code=code,
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.UNCERTAIN,
                title=f"{q.question_id} mark is {primary.readability.value.lower()}",
                message=(
                    f"Observed annotation '{primary.raw_label}' for {q.question_id} could not "
                    f"be reliably read as a single numeric award.{cand_note} GradeGuard will not guess."
                ),
                question_ids=[q.question_id],
                evidence=[primary.evidence] + related_ev,
                review_action="Inspect the original physical booklet page to confirm the awarded mark.",
            )
            row_flags.append(f.code)
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=None,
                    kind=primary.kind.value,
                    countable=False,
                    inclusion_reason=f"{primary.readability.value} — withheld from definite total",
                    readability=primary.readability,
                    evidence=primary.evidence,
                    related_evidence=related_ev,
                    flags=row_flags,
                )
            )
            continue

        # Handle absent mark on attempted question (GG04)
        if primary.readability == Readability.ABSENT or _parse_dec(primary.value) is None:
            completeness_ok = False
            all_countable_resolved = False
            unresolved_reasons.append(f"{q.question_id} attempted without mark")
            f = add_flag(
                code="POTENTIALLY_UNMARKED",
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.MISSING,
                title=f"Attempted answer {q.question_id} lacks an awarded mark",
                message=(
                    f"Answer for {q.question_id} appears attempted ({primary.raw_label}), "
                    f"but no numeric mark is recorded."
                ),
                question_ids=[q.question_id],
                evidence=[primary.evidence],
                review_action="Confirm with the examiner whether this answer needs evaluation.",
            )
            row_flags.append(f.code)
            ledger_rows.append(
                LedgerRow(
                    question_id=q.question_id,
                    parent_id=q.parent_id,
                    maximum=q.maximum,
                    awarded=None,
                    kind=primary.kind.value,
                    countable=False,
                    inclusion_reason="Attempted answer missing mark",
                    readability=Readability.ABSENT,
                    evidence=primary.evidence,
                    related_evidence=related_ev,
                    flags=row_flags,
                )
            )
            continue

        # Valid readable numeric mark
        val = _parse_dec(primary.value)
        assert val is not None
        max_dec = Decimal(str(q.maximum))

        # Bounds checks (GG06, GG22)
        if val > max_dec:
            bounds_ok = False
            f = add_flag(
                code="BOUNDS_EXCEEDED",
                severity=FlagSeverity.CRITICAL,
                status=FlagStatus.CONFLICT,
                title=f"{q.question_id} award exceeds maximum marks",
                message=(
                    f"Awarded {_fmt_dec(val)} exceeds the printed maximum of {_fmt_dec(max_dec)} "
                    f"for {q.question_id}."
                ),
                question_ids=[q.question_id],
                evidence=[primary.evidence, q.evidence],
                review_action="Verify the maximum mark and the examiner's intended score.",
            )
            row_flags.append(f.code)

        if val < Decimal("0") and not qp.negative_marking_allowed:
            bounds_ok = False
            has_uncertainty = True
            f = add_flag(
                code="NEGATIVE_MARK_NO_POLICY",
                severity=FlagSeverity.REVIEW,
                status=FlagStatus.UNCERTAIN,
                title=f"Negative mark recorded on {q.question_id} without explicit policy",
                message=(
                    f"Observed award {_fmt_dec(val)} for {q.question_id}, but the supplied "
                    f"question paper does not specify a negative-marking policy."
                ),
                question_ids=[q.question_id],
                evidence=[primary.evidence, q.evidence],
                review_action="Confirm whether negative marking is authorized for this paper.",
            )
            row_flags.append(f.code)

        # Subpart vs parent deduplication (GG09, GG10)
        if is_subpart:
            countable = False
            inclusion_reason = f"Component of {q.parent_id} (deduplicated to avoid double-counting)"
        elif in_ambig_group:
            countable = False
            all_countable_resolved = False
            unresolved_reasons.append(f"{q.question_id} in ambiguous optional group {q.optional_group_id}")
            inclusion_reason = f"In optional group {q.optional_group_id} — selection ambiguous"
        else:
            countable = True
            inclusion_reason = (
                "Explicitly selected optional answer"
                if q.question_id in selected_questions
                else "Counted compulsory question total"
            )
            countable_sum += val
            confirmed_terms.append(_fmt_dec(val))

        # If this question has children, verify subtotal == sum(children) (GG09, GG10)
        if has_children:
            children = parent_to_children[q.question_id]
            child_vals: List[Decimal] = []
            children_complete = True
            child_ev: List[EvidenceRef] = []
            for ch in children:
                ch_obs = active_by_q.get(ch.question_id, [])
                if ch_obs and ch_obs[0].readability == Readability.READABLE:
                    parsed_ch = _parse_dec(ch_obs[0].value)
                    if parsed_ch is not None:
                        child_vals.append(parsed_ch)
                        child_ev.append(ch_obs[0].evidence)
                        continue
                children_complete = False

            if children_complete and child_vals:
                child_sum = sum(child_vals, Decimal("0"))
                if child_sum != val:
                    subtotals_ok = False
                    f = add_flag(
                        code="SUBTOTAL_MISMATCH",
                        severity=FlagSeverity.CRITICAL,
                        status=FlagStatus.CONFLICT,
                        title=f"{q.question_id} subtotal disagrees with subparts",
                        message=(
                            f"Subparts of {q.question_id} sum to {_fmt_dec(child_sum)}, "
                            f"but the recorded {q.question_id} total is {_fmt_dec(val)}."
                        ),
                        question_ids=[q.question_id] + [c.question_id for c in children],
                        evidence=child_ev + [primary.evidence],
                        review_action="Reconcile component marks against the question-level total.",
                    )
                    row_flags.append(f.code)

        ledger_rows.append(
            LedgerRow(
                question_id=q.question_id,
                parent_id=q.parent_id,
                maximum=q.maximum,
                awarded=_fmt_dec(val),
                awarded_numeric=float(val),
                kind=primary.kind.value,
                countable=countable,
                inclusion_reason=inclusion_reason,
                readability=primary.readability,
                evidence=primary.evidence,
                related_evidence=related_ev,
                flags=row_flags,
            )
        )

    # ── 5. Arithmetic & cross-document reconciliation (F05, F07) ─────────
    cover_dec = _parse_dec(case.cover_total)
    reg_dec = _parse_dec(case.register_total)

    if identity_mismatch:
        all_countable_resolved = False
        unresolved_reasons.append("Candidate or exam identifier mismatch")

    definite_total_dec: Optional[Decimal] = countable_sum if all_countable_resolved else None
    diff_cover: Optional[Decimal] = None
    diff_reg: Optional[Decimal] = None
    diff_cover_reg: Optional[Decimal] = None

    if definite_total_dec is not None and cover_dec is not None:
        diff_cover = definite_total_dec - cover_dec
        if diff_cover != Decimal("0"):
            sign = "+" if diff_cover > 0 else ""
            add_flag(
                code="TOTAL_MISMATCH",
                severity=FlagSeverity.CRITICAL,
                status=FlagStatus.CONFLICT,
                title=f"Computed sum disagrees with cover total ({sign}{_fmt_dec(diff_cover)})",
                message=(
                    f"Confirmed observed marks sum to {_fmt_dec(definite_total_dec)} "
                    f"({' + '.join(confirmed_terms)}), but the cover sheet records "
                    f"{_fmt_dec(cover_dec)} (difference: {sign}{_fmt_dec(diff_cover)} marks)."
                ),
                evidence=[
                    r.evidence for r in ledger_rows if r.countable and r.evidence is not None
                ]
                + ([case.cover_evidence] if case.cover_evidence else []),
                review_action="Verify each awarded mark and reconcile the cover sheet total.",
            )

    if cover_dec is not None and reg_dec is not None:
        diff_cover_reg = cover_dec - reg_dec
        if diff_cover_reg != Decimal("0"):
            sign = "+" if diff_cover_reg > 0 else ""
            add_flag(
                code="REGISTER_MISMATCH",
                severity=FlagSeverity.CRITICAL,
                status=FlagStatus.CONFLICT,
                title=f"Cover vs marks register transcription mismatch ({sign}{_fmt_dec(diff_cover_reg)})",
                message=(
                    f"Cover sheet records {_fmt_dec(cover_dec)}, but the marks register "
                    f"records {_fmt_dec(reg_dec)} (difference: {sign}{_fmt_dec(diff_cover_reg)} marks)."
                ),
                evidence=[
                    e for e in (case.cover_evidence, case.register_evidence) if e is not None
                ],
                review_action="Verify the marks transfer from the booklet cover sheet to the register.",
            )

    if definite_total_dec is not None and reg_dec is not None:
        diff_reg = definite_total_dec - reg_dec

    # Build human-readable summary checks table
    checks.append(
        CheckSummary(
            name="Required answers have readable awarded marks",
            status=(
                FlagStatus.MISSING
                if not completeness_ok
                else FlagStatus.UNCERTAIN
                if has_uncertainty
                else FlagStatus.MATCH
            ),
            evidence_summary="Booklet pages verified",
            detail=(
                "One or more required answers lack a clear numeric mark."
                if not completeness_ok
                else "One or more marks or selections are uncertain."
                if has_uncertainty
                else "All countable questions have unambiguous numeric awards."
            ),
        )
    )
    checks.append(
        CheckSummary(
            name="Awarded marks within maxima and policy bounds",
            status=FlagStatus.CONFLICT if not bounds_ok else FlagStatus.MATCH,
            evidence_summary=f"Question paper ({case.question_paper.exam_code})",
            detail=(
                "At least one mark violates maximum or negative-marking policy."
                if not bounds_ok
                else "All readable marks lie within stated bounds."
            ),
        )
    )
    if parent_to_children:
        checks.append(
            CheckSummary(
                name="Subpart totals match component sums",
                status=FlagStatus.CONFLICT if not subtotals_ok else FlagStatus.MATCH,
                evidence_summary="Booklet subpart ledger",
                detail=(
                    "A parent question total disagrees with its subpart sum."
                    if not subtotals_ok
                    else "Subpart components match recorded question totals (counted once)."
                ),
            )
        )
    checks.append(
        CheckSummary(
            name="Sum of unambiguous awarded marks vs cover",
            status=(
                FlagStatus.UNCERTAIN
                if definite_total_dec is None
                else FlagStatus.CONFLICT
                if (diff_cover is not None and diff_cover != 0)
                else FlagStatus.MATCH
            ),
            evidence_summary=(
                f"Computed: {_fmt_dec(definite_total_dec) if definite_total_dec is not None else 'WITHHELD'}; "
                f"Cover: {_fmt_dec(cover_dec) if cover_dec is not None else 'N/A'}"
            ),
            detail=(
                f"Definite total withheld: {'; '.join(unresolved_reasons)}."
                if definite_total_dec is None
                else f"Discrepancy of {_fmt_dec(diff_cover)} marks."
                if (diff_cover is not None and diff_cover != 0)
                else "Exact arithmetic match between booklet marks and cover sheet."
            ),
        )
    )
    if reg_dec is not None:
        checks.append(
            CheckSummary(
                name="Cover total vs marks register",
                status=(
                    FlagStatus.CONFLICT
                    if (diff_cover_reg is not None and diff_cover_reg != 0)
                    else FlagStatus.MATCH
                ),
                evidence_summary=(
                    f"Cover: {_fmt_dec(cover_dec) if cover_dec is not None else 'N/A'}; "
                    f"Register: {_fmt_dec(reg_dec)}"
                ),
                detail=(
                    "Transcription conflict between cover sheet and register."
                    if (diff_cover_reg is not None and diff_cover_reg != 0)
                    else "Cover sheet total matches marks register."
                ),
            )
        )

    # ── 6. Overall disposition (zero false-clear gate) ───────────────────
    unresolved_flags = [
        f
        for f in flags
        if f.status in (FlagStatus.CONFLICT, FlagStatus.MISSING, FlagStatus.UNCERTAIN)
    ]
    disposition = (
        Disposition.REVIEW_REQUIRED
        if (unresolved_flags or not all_countable_resolved)
        else Disposition.READY_FOR_HUMAN_REVIEW
    )

    priority_score = sum(
        30
        if f.severity == FlagSeverity.CRITICAL
        else 15
        if f.severity == FlagSeverity.REVIEW
        else 0
        for f in unresolved_flags
    )

    expr = " + ".join(confirmed_terms) if confirmed_terms else "0"

    marks_summary = MarksSummary(
        confirmed_countable_sum=_fmt_dec(countable_sum),
        confirmed_countable_sum_numeric=float(countable_sum),
        confirmed_expression=expr,
        all_countable_marks_resolved=all_countable_resolved,
        definite_total=_fmt_dec(definite_total_dec) if definite_total_dec is not None else None,
        definite_total_numeric=float(definite_total_dec) if definite_total_dec is not None else None,
        cover_total=_fmt_dec(cover_dec) if cover_dec is not None else None,
        cover_total_numeric=float(cover_dec) if cover_dec is not None else None,
        register_total=_fmt_dec(reg_dec) if reg_dec is not None else None,
        register_total_numeric=float(reg_dec) if reg_dec is not None else None,
        difference_cover=_fmt_dec(diff_cover) if diff_cover is not None else None,
        difference_register=_fmt_dec(diff_reg) if diff_reg is not None else None,
        difference_cover_register=_fmt_dec(diff_cover_reg) if diff_cover_reg is not None else None,
        max_marks=qp.max_marks,
        unresolved_reason="; ".join(unresolved_reasons) if unresolved_reasons else None,
    )

    return AuditReport(
        case_id=case.case_id,
        title=case.title,
        scenario_tag=case.scenario_tag,
        split=case.split,
        exam_code=qp.exam_code,
        max_marks=qp.max_marks,
        status=disposition,
        demo_only=case.demo_only,
        marks=marks_summary,
        question_ledger=ledger_rows,
        flags=flags,
        checks=checks,
        documents=case.documents,
        ignored_distractors=ignored_distractors,
        injection_alerts=injection_alerts,
        priority_score=priority_score,
        generated_at=datetime.now(timezone.utc).isoformat(),
    )
