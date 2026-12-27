"""One-shot build script: generates 24 fixtures, runs benchmark, creates PDF report."""

from __future__ import annotations

import json
from pathlib import Path

from engine.evaluator import run_benchmark
from engine.fixtures_renderer import generate_all_fixtures
from engine.report_generator import generate_overview_pdf

ROOT_DIR = Path(__file__).resolve().parent


def main() -> None:
    print("1/3 Generating 24 synthetic exam PDF packs + PNG page renders...")
    cases, gt = generate_all_fixtures()
    print(f"    -> Generated {len(cases)} fixtures (dev={len(gt['dev_split'])}, held_out={len(gt['held_out_split'])})")

    print("2/3 Running GradeGuard vs Naive Baseline benchmark...")
    summary = run_benchmark(cases, persist=True)
    gg = summary["gradeguard"]["overall"]
    bl = summary["baseline"]["overall"]
    print(f"    -> GradeGuard: {gg['passed_cases']}/{gg['total_cases']} PASS | False-clears: {gg['false_clear_count']} | Precision: {gg['issue_precision_counts']} | Recall: {gg['issue_recall_counts']}")
    print(f"    -> Baseline:   {bl['passed_cases']}/{bl['total_cases']} PASS | False-clears: {bl['false_clear_count']} | Precision: {bl['issue_precision_counts']} | Recall: {bl['issue_recall_counts']}")

    print("3/3 Generating <=2-page Executive Overview PDF...")
    pdf_path = generate_overview_pdf(summary, ROOT_DIR / "report" / "GradeGuard_Overview.pdf")
    print(f"    -> Saved {pdf_path}")


if __name__ == "__main__":
    main()
