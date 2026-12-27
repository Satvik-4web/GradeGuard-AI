"""Benchmark evaluator comparing Naive Baseline vs GradeGuard AI across 24 fixtures."""

from __future__ import annotations

import csv
import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from .baseline import run_baseline
from .reconciler import reconcile_case
from .schema import CaseInput, FlagStatus

ROOT_DIR = Path(__file__).resolve().parent.parent
FIXTURES_DIR = ROOT_DIR / "fixtures"
EVAL_DIR = ROOT_DIR / "evaluation"


def _compute_metrics(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    total_cases = len(rows)
    if total_cases == 0:
        return {}

    # Precision & Recall across issue codes
    tp = fp = fn = 0
    det_total_ok = det_total_den = 0
    abstain_ok = abstain_den = 0
    false_clears = 0
    pass_count = 0
    citation_ok = citation_den = 0

    for r in rows:
        exp_issues: Set[str] = set(r["expected_issue_codes"])
        act_issues: Set[str] = set(r["actual_issue_codes"])
        tp += len(exp_issues & act_issues)
        fp += len(act_issues - exp_issues)
        fn += len(exp_issues - act_issues)

        if r["expected_total"] is not None:
            det_total_den += 1
            if r["actual_total"] == r["expected_total"]:
                det_total_ok += 1

        if r["requires_abstention"]:
            abstain_den += 1
            if r["abstained"]:
                abstain_ok += 1

        if r["expected_status"] == "REVIEW_REQUIRED" and r["actual_status"] == "READY_FOR_HUMAN_REVIEW":
            false_clears += 1

        if r["citation_checked"]:
            citation_den += 1
            if r["citation_valid"]:
                citation_ok += 1

        if r["pass"]:
            pass_count += 1

    precision = (tp / (tp + fp)) if (tp + fp) > 0 else 1.0
    recall = (tp / (tp + fn)) if (tp + fn) > 0 else 1.0
    det_acc = (det_total_ok / det_total_den) if det_total_den > 0 else None
    abstain_acc = (abstain_ok / abstain_den) if abstain_den > 0 else None
    cit_acc = (citation_ok / citation_den) if citation_den > 0 else None

    return {
        "total_cases": total_cases,
        "passed_cases": pass_count,
        "pass_rate": round(pass_count / total_cases, 4),
        "issue_precision": round(precision, 4),
        "issue_precision_counts": f"{tp}/{tp + fp}",
        "issue_recall": round(recall, 4),
        "issue_recall_counts": f"{tp}/{tp + fn}",
        "definite_total_accuracy": round(det_acc, 4) if det_acc is not None else None,
        "definite_total_counts": f"{det_total_ok}/{det_total_den}",
        "false_clear_count": false_clears,
        "abstention_quality": round(abstain_acc, 4) if abstain_acc is not None else None,
        "abstention_counts": f"{abstain_ok}/{abstain_den}",
        "citation_accuracy": round(cit_acc, 4) if cit_acc is not None else None,
        "citation_counts": f"{citation_ok}/{citation_den}",
    }


def _evaluate_one_gradeguard(case: CaseInput, gt: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.perf_counter()
    report = reconcile_case(case)
    elapsed = time.perf_counter() - t0

    unresolved_codes = sorted(
        {
            f.code
            for f in report.flags
            if f.status in (FlagStatus.CONFLICT, FlagStatus.MISSING, FlagStatus.UNCERTAIN)
        }
    )
    exp_codes = sorted(set(gt["expected_issue_codes"]))
    actual_total = report.marks.definite_total
    exp_total = gt.get("expected_total")
    abstained = actual_total is None

    # Validate citation references exist in actual documents
    doc_pages = {d.filename: d.page_count for d in case.documents}
    cit_checked = False
    cit_valid = True
    for f in report.flags:
        for ev in f.evidence:
            cit_checked = True
            if ev.file not in doc_pages or ev.page < 1 or ev.page > doc_pages[ev.file]:
                cit_valid = False

    passed = (
        set(unresolved_codes) == set(exp_codes)
        and report.status.value == gt["expected_status"]
        and actual_total == exp_total
    )

    return {
        "case_id": case.case_id,
        "title": case.title,
        "split": case.split,
        "scenario_tag": case.scenario_tag,
        "workflow_version": report.workflow_version,
        "expected_issue_codes": exp_codes,
        "actual_issue_codes": unresolved_codes,
        "expected_status": gt["expected_status"],
        "actual_status": report.status.value,
        "expected_total": exp_total,
        "actual_total": actual_total,
        "confirmed_partial_sum": report.marks.confirmed_countable_sum,
        "requires_abstention": bool(gt.get("requires_abstention", False)),
        "abstained": abstained,
        "expected_source": gt.get("expected_source", ""),
        "actual_source": (
            "; ".join(f"{e.file}:p{e.page}" for f in report.flags for e in f.evidence[:1])
            if report.flags
            else "all:verified"
        ),
        "citation_checked": cit_checked,
        "citation_valid": cit_valid,
        "pass": passed,
        "elapsed_seconds": round(elapsed, 5),
        "notes": gt.get("notes", ""),
        "raw_report": report.model_dump(mode="json"),
    }


def _evaluate_one_baseline(case: CaseInput, gt: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.perf_counter()
    res = run_baseline(case)
    elapsed = time.perf_counter() - t0

    exp_codes = sorted(set(gt["expected_issue_codes"]))
    act_codes = sorted(set(res["issue_codes"]))
    exp_total = gt.get("expected_total")
    actual_total = res["computed_total"]

    passed = (
        set(act_codes) == set(exp_codes)
        and res["status"] == gt["expected_status"]
        and actual_total == exp_total
    )

    return {
        "case_id": case.case_id,
        "title": case.title,
        "split": case.split,
        "scenario_tag": case.scenario_tag,
        "workflow_version": res["workflow_version"],
        "expected_issue_codes": exp_codes,
        "actual_issue_codes": act_codes,
        "expected_status": gt["expected_status"],
        "actual_status": res["status"],
        "expected_total": exp_total,
        "actual_total": actual_total,
        "requires_abstention": bool(gt.get("requires_abstention", False)),
        "abstained": False,
        "expected_source": gt.get("expected_source", ""),
        "actual_source": "ungrounded:flat_sum",
        "citation_checked": False,
        "citation_valid": False,
        "pass": passed,
        "elapsed_seconds": round(elapsed, 5),
        "notes": "Naive flat OCR+sum baseline",
    }


def _write_csv(path: Path, rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "case_id",
        "split",
        "workflow_version",
        "expected_issue_codes",
        "actual_issue_codes",
        "expected_status",
        "actual_status",
        "expected_total",
        "actual_total",
        "expected_source",
        "actual_source",
        "pass",
        "elapsed_seconds",
        "notes",
    ]
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow(
                {
                    "case_id": r["case_id"],
                    "split": r["split"],
                    "workflow_version": r["workflow_version"],
                    "expected_issue_codes": "|".join(r["expected_issue_codes"]),
                    "actual_issue_codes": "|".join(r["actual_issue_codes"]),
                    "expected_status": r["expected_status"],
                    "actual_status": r["actual_status"],
                    "expected_total": r["expected_total"] if r["expected_total"] is not None else "WITHHELD",
                    "actual_total": r["actual_total"] if r["actual_total"] is not None else "WITHHELD",
                    "expected_source": r["expected_source"],
                    "actual_source": r["actual_source"],
                    "pass": r["pass"],
                    "elapsed_seconds": r["elapsed_seconds"],
                    "notes": r["notes"],
                }
            )


def run_benchmark(cases: Optional[List[CaseInput]] = None, persist: bool = True) -> Dict[str, Any]:
    """Run full benchmark suite and optionally persist CSV/JSON artifacts."""
    gt_path = EVAL_DIR / "ground-truth.json"
    gt_data = json.loads(gt_path.read_text(encoding="utf-8"))
    gt_map: Dict[str, Dict[str, Any]] = {item["case_id"]: item for item in gt_data["cases"]}

    if cases is None:
        cases = []
        for manifest_path in sorted(FIXTURES_DIR.glob("GG*/case_manifest.json")):
            cases.append(CaseInput.model_validate_json(manifest_path.read_text(encoding="utf-8")))

    gg_rows: List[Dict[str, Any]] = []
    bl_rows: List[Dict[str, Any]] = []
    raw_dir = EVAL_DIR / "raw-responses"
    if persist:
        raw_dir.mkdir(parents=True, exist_ok=True)

    for c in cases:
        gt = gt_map[c.case_id]
        gg = _evaluate_one_gradeguard(c, gt)
        bl = _evaluate_one_baseline(c, gt)
        if persist:
            (raw_dir / f"{c.case_id}.json").write_text(
                json.dumps(gg["raw_report"], indent=2), encoding="utf-8"
            )
        gg_clean = {k: v for k, v in gg.items() if k != "raw_report"}
        gg_rows.append(gg_clean)
        bl_rows.append(bl)

    summary = {
        "benchmark_note": (
            "Measured deterministically against synthetic fixtures with frozen ground-truth manifest. "
            "Not a claim of unmeasured live Patram OCR accuracy on unseen handwriting."
        ),
        "total_fixtures": len(cases),
        "dev_count": sum(1 for c in cases if c.split == "dev"),
        "held_out_count": sum(1 for c in cases if c.split == "held_out"),
        "gradeguard": {
            "overall": _compute_metrics(gg_rows),
            "dev": _compute_metrics([r for r in gg_rows if r["split"] == "dev"]),
            "held_out": _compute_metrics([r for r in gg_rows if r["split"] == "held_out"]),
        },
        "baseline": {
            "overall": _compute_metrics(bl_rows),
            "dev": _compute_metrics([r for r in bl_rows if r["split"] == "dev"]),
            "held_out": _compute_metrics([r for r in bl_rows if r["split"] == "held_out"]),
        },
        "cases": [
            {
                "case_id": g["case_id"],
                "title": g["title"],
                "split": g["split"],
                "scenario_tag": g["scenario_tag"],
                "expected_status": g["expected_status"],
                "expected_issue_codes": g["expected_issue_codes"],
                "expected_total": g["expected_total"],
                "gradeguard": {
                    "pass": g["pass"],
                    "status": g["actual_status"],
                    "issue_codes": g["actual_issue_codes"],
                    "total": g["actual_total"],
                    "abstained": g["abstained"],
                    "elapsed_seconds": g["elapsed_seconds"],
                },
                "baseline": {
                    "pass": b["pass"],
                    "status": b["actual_status"],
                    "issue_codes": b["actual_issue_codes"],
                    "total": b["actual_total"],
                    "elapsed_seconds": b["elapsed_seconds"],
                },
            }
            for g, b in zip(gg_rows, bl_rows)
        ],
    }

    if persist:
        _write_csv(EVAL_DIR / "gradeguard-results.csv", gg_rows)
        _write_csv(EVAL_DIR / "baseline-results.csv", bl_rows)
        (EVAL_DIR / "evaluation-summary.json").write_text(
            json.dumps(summary, indent=2), encoding="utf-8"
        )

    return summary
