export interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface EvidenceRef {
  file: string;
  page: number;
  printed_page?: number | null;
  text: string;
  bbox?: BBox | null;
}

export interface DocumentMeta {
  filename: string;
  role: string;
  candidate_id?: string | null;
  exam_code?: string | null;
  page_count: number;
  expected_page_count?: number | null;
  visible_printed_pages?: number[] | null;
  scan_notes?: string | null;
  rotation_degrees: Record<string, number>;
  raw_text_notes: string[];
}

export interface LedgerRow {
  question_id: string;
  parent_id?: string | null;
  maximum: number;
  awarded?: string | null;
  awarded_numeric?: number | null;
  kind: string;
  countable: boolean;
  inclusion_reason: string;
  readability: 'READABLE' | 'ABSENT' | 'AMBIGUOUS' | 'UNREADABLE' | 'NOT_APPLICABLE';
  evidence?: EvidenceRef | null;
  related_evidence: EvidenceRef[];
  flags: string[];
}

export type FlagStatus = 'MATCH' | 'CONFLICT' | 'MISSING' | 'UNCERTAIN' | 'NOT_APPLICABLE';
export type ResolutionState = 'PENDING' | 'CONFIRMED' | 'DISMISSED' | 'NEEDS_MORE_EVIDENCE';

export interface AuditFlag {
  flag_id: string;
  code: string;
  severity: 'INFO' | 'REVIEW' | 'CRITICAL';
  status: FlagStatus;
  title: string;
  message: string;
  question_ids: string[];
  evidence: EvidenceRef[];
  review_action: string;
  resolution: ResolutionState;
  reviewer_note?: string | null;
  resolved_at?: string | null;
}

export interface CheckSummary {
  name: string;
  status: FlagStatus;
  evidence_summary: string;
  detail: string;
}

export interface MarksSummary {
  confirmed_countable_sum: string;
  confirmed_countable_sum_numeric: number;
  confirmed_expression: string;
  all_countable_marks_resolved: boolean;
  definite_total?: string | null;
  cover_total?: string | null;
  register_total?: string | null;
  difference_cover?: string | null;
  difference_register?: string | null;
  difference_cover_register?: string | null;
  max_marks: number;
  unresolved_reason?: string | null;
}

export interface AuditReport {
  case_id: string;
  title: string;
  scenario_tag: string;
  split: string;
  exam_code: string;
  max_marks: number;
  status: 'READY_FOR_HUMAN_REVIEW' | 'REVIEW_REQUIRED';
  demo_only: boolean;
  workflow_version: string;
  advisory_notice: string;
  marks: MarksSummary;
  question_ledger: LedgerRow[];
  flags: AuditFlag[];
  checks: CheckSummary[];
  documents: DocumentMeta[];
  ignored_distractors: Array<{
    obs_id: string;
    question_id: string;
    raw_label: string;
    kind: string;
    evidence: EvidenceRef;
  }>;
  injection_alerts: string[];
  priority_score: number;
  generated_at: string;
}

export interface CaseListItem {
  case_id: string;
  title: string;
  scenario_tag: string;
  split: string;
  exam_code: string;
  status: 'READY_FOR_HUMAN_REVIEW' | 'REVIEW_REQUIRED';
  confirmed_sum: string;
  definite_total?: string | null;
  cover_total?: string | null;
  register_total?: string | null;
  max_marks: number;
  unresolved_flags: number;
  priority_score: number;
  flag_codes: string[];
  has_injection_alert: boolean;
}

export interface BaselineResult {
  case_id: string;
  workflow_version: string;
  computed_total: string;
  raw_total: number;
  included_observations: number;
  issue_codes: string[];
  status: string;
  abstained: boolean;
}

export interface CaseDetailResponse {
  case: Record<string, unknown>;
  report: AuditReport;
  baseline: BaselineResult;
  ground_truth?: {
    expected_issue_codes: string[];
    expected_status: string;
    expected_total?: string | null;
    requires_abstention: boolean;
    notes: string;
  } | null;
}

export interface MetricsBlock {
  total_cases: number;
  passed_cases: number;
  pass_rate: number;
  issue_precision: number;
  issue_precision_counts: string;
  issue_recall: number;
  issue_recall_counts: string;
  definite_total_accuracy: number | null;
  definite_total_counts: string;
  false_clear_count: number;
  abstention_quality: number | null;
  abstention_counts: string;
  citation_accuracy: number | null;
  citation_counts: string;
}

export interface BenchmarkSummary {
  benchmark_note: string;
  total_fixtures: number;
  dev_count: number;
  held_out_count: number;
  gradeguard: {
    overall: MetricsBlock;
    dev: MetricsBlock;
    held_out: MetricsBlock;
  };
  baseline: {
    overall: MetricsBlock;
    dev: MetricsBlock;
    held_out: MetricsBlock;
  };
  cases: Array<{
    case_id: string;
    title: string;
    split: string;
    scenario_tag: string;
    expected_status: string;
    expected_issue_codes: string[];
    expected_total?: string | null;
    gradeguard: {
      pass: boolean;
      status: string;
      issue_codes: string[];
      total?: string | null;
      abstained: boolean;
      elapsed_seconds: number;
    };
    baseline: {
      pass: boolean;
      status: string;
      issue_codes: string[];
      total?: string | null;
      elapsed_seconds: number;
    };
  }>;
}
