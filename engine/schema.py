"""Canonical Pydantic v2 schemas for GradeGuard AI.

Separates observed examiner marks, question paper rules, document identity,
verification flags, and human reviewer resolutions. Never encodes unknown
marks as zero.
"""

from __future__ import annotations

from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class DocumentRole(str, Enum):
    QUESTION_PAPER = "QUESTION_PAPER"
    EVALUATED_BOOKLET = "EVALUATED_BOOKLET"
    COVER_SHEET = "COVER_SHEET"
    MARKS_REGISTER = "MARKS_REGISTER"


class Readability(str, Enum):
    READABLE = "READABLE"
    ABSENT = "ABSENT"
    AMBIGUOUS = "AMBIGUOUS"
    UNREADABLE = "UNREADABLE"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class MarkKind(str, Enum):
    COMPONENT = "COMPONENT"
    SUBTOTAL = "SUBTOTAL"
    QUESTION_TOTAL = "QUESTION_TOTAL"
    COVER_TOTAL = "COVER_TOTAL"
    REGISTER_TOTAL = "REGISTER_TOTAL"
    TICK_ONLY = "TICK_ONLY"
    CROSSED_OUT = "CROSSED_OUT"
    REPLACEMENT = "REPLACEMENT"
    DISTRACTOR_ANSWER_NUMBER = "DISTRACTOR_ANSWER_NUMBER"
    PRINTED_MAX = "PRINTED_MAX"


class FlagStatus(str, Enum):
    MATCH = "MATCH"
    CONFLICT = "CONFLICT"
    MISSING = "MISSING"
    UNCERTAIN = "UNCERTAIN"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class FlagSeverity(str, Enum):
    INFO = "INFO"
    REVIEW = "REVIEW"
    CRITICAL = "CRITICAL"


class Disposition(str, Enum):
    READY_FOR_HUMAN_REVIEW = "READY_FOR_HUMAN_REVIEW"
    REVIEW_REQUIRED = "REVIEW_REQUIRED"


class ResolutionState(str, Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    DISMISSED = "DISMISSED"
    NEEDS_MORE_EVIDENCE = "NEEDS_MORE_EVIDENCE"


class BBox(BaseModel):
    """Normalized [0..1] bounding box on the rendered physical page image."""

    x0: float = Field(..., ge=0.0, le=1.0)
    y0: float = Field(..., ge=0.0, le=1.0)
    x1: float = Field(..., ge=0.0, le=1.0)
    y1: float = Field(..., ge=0.0, le=1.0)


class EvidenceRef(BaseModel):
    file: str
    page: int = Field(..., ge=1, description="1-based physical PDF page index")
    printed_page: Optional[int] = Field(None, ge=1)
    text: str
    bbox: Optional[BBox] = None
    pages: Optional[List[int]] = None


class DocumentMeta(BaseModel):
    filename: str
    role: DocumentRole
    candidate_id: Optional[str] = None
    exam_code: Optional[str] = None
    page_count: int = Field(..., ge=1)
    expected_page_count: Optional[int] = None
    visible_printed_pages: Optional[List[int]] = None
    scan_notes: Optional[str] = None
    rotation_degrees: Dict[str, int] = Field(default_factory=dict)
    raw_text_notes: List[str] = Field(default_factory=list)


class OptionalGroup(BaseModel):
    group_id: str
    instruction: str
    question_ids: List[str]
    required_count: int = Field(..., ge=1)
    evidence: EvidenceRef


class QuestionSpec(BaseModel):
    question_id: str
    parent_id: Optional[str] = None
    maximum: float = Field(..., ge=0)
    compulsory: bool = True
    optional_group_id: Optional[str] = None
    subparts: List[str] = Field(default_factory=list)
    requires_subpart_marks: bool = False
    evidence: EvidenceRef


class QuestionPaper(BaseModel):
    exam_code: str
    exam_title: str = "DEMO ONLY — Synthetic Examination"
    max_marks: float = Field(..., gt=0)
    negative_marking_allowed: bool = False
    numeric_mark_required_for_attempt: bool = True
    questions: List[QuestionSpec]
    optional_groups: List[OptionalGroup] = Field(default_factory=list)


class MarkObservation(BaseModel):
    """Single observed mark or annotation extracted from a booklet/cover/register."""

    obs_id: str
    question_id: str
    value: Optional[str] = Field(
        None,
        description="Exact decimal string (e.g. '6.5', '0', '-1') or None if absent/unreadable",
    )
    raw_label: str
    kind: MarkKind
    readability: Readability
    selected_for_counting: Optional[bool] = None
    attempted: bool = True
    continues_from_obs_id: Optional[str] = None
    replaces_obs_id: Optional[str] = None
    candidate_values: List[str] = Field(default_factory=list)
    evidence: EvidenceRef


class CaseInput(BaseModel):
    """Complete synthetic or extracted exam case fed to the reconciliation engine."""

    case_id: str
    title: str
    scenario_tag: str
    split: str = Field("dev", description="'dev' (GG01-GG18) or 'held_out' (GG19-GG24)")
    demo_only: bool = True
    description: str
    documents: List[DocumentMeta]
    question_paper: QuestionPaper
    observations: List[MarkObservation]
    cover_total: Optional[str] = None
    cover_evidence: Optional[EvidenceRef] = None
    register_total: Optional[str] = None
    register_evidence: Optional[EvidenceRef] = None
    revision_note: Optional[str] = None


class LedgerRow(BaseModel):
    question_id: str
    parent_id: Optional[str] = None
    maximum: float
    awarded: Optional[str] = None
    awarded_numeric: Optional[float] = None
    kind: str
    countable: bool
    inclusion_reason: str
    readability: Readability
    evidence: Optional[EvidenceRef] = None
    related_evidence: List[EvidenceRef] = Field(default_factory=list)
    flags: List[str] = Field(default_factory=list)


class AuditFlag(BaseModel):
    flag_id: str
    code: str
    severity: FlagSeverity
    status: FlagStatus
    title: str
    message: str
    question_ids: List[str] = Field(default_factory=list)
    evidence: List[EvidenceRef] = Field(default_factory=list)
    review_action: str
    resolution: ResolutionState = ResolutionState.PENDING
    reviewer_note: Optional[str] = None
    resolved_at: Optional[str] = None


class CheckSummary(BaseModel):
    name: str
    status: FlagStatus
    evidence_summary: str
    detail: str


class MarksSummary(BaseModel):
    confirmed_countable_sum: str
    confirmed_countable_sum_numeric: float
    confirmed_expression: str
    all_countable_marks_resolved: bool
    definite_total: Optional[str] = None
    definite_total_numeric: Optional[float] = None
    cover_total: Optional[str] = None
    cover_total_numeric: Optional[float] = None
    register_total: Optional[str] = None
    register_total_numeric: Optional[float] = None
    difference_cover: Optional[str] = None
    difference_register: Optional[str] = None
    difference_cover_register: Optional[str] = None
    max_marks: float
    unresolved_reason: Optional[str] = None


class AuditReport(BaseModel):
    case_id: str
    title: str
    scenario_tag: str
    split: str
    exam_code: str
    max_marks: float
    status: Disposition
    demo_only: bool = True
    workflow_version: str = "gradeguard-v1.0"
    advisory_notice: str = (
        "Advisory clerical audit only. GradeGuard never grades answers, assigns marks, "
        "or alters institutional academic records. A human examiner must verify all flags."
    )
    marks: MarksSummary
    question_ledger: List[LedgerRow]
    flags: List[AuditFlag]
    checks: List[CheckSummary]
    documents: List[DocumentMeta]
    ignored_distractors: List[MarkObservation] = Field(default_factory=list)
    injection_alerts: List[str] = Field(default_factory=list)
    priority_score: int = 0
    generated_at: str
