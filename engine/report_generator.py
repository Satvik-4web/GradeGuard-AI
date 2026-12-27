"""Export generators for Markdown, CSV, JSON, and 2-page PDF Overview report."""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Any, Dict

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from .schema import AuditReport


def render_markdown_report(report: AuditReport) -> str:
    """Render an evidence-backed Markdown audit report."""
    lines = [
        f"# GradeGuard AI — Audit Report: `{report.case_id}`",
        "",
        f"> **DEMO ONLY — ADVISORY CLERICAL AUDIT.** {report.advisory_notice}",
        "",
        f"- **Scenario:** {report.title} (`{report.scenario_tag}`)",
        f"- **Exam Code:** `{report.exam_code}` | **Max Marks:** {report.max_marks}",
        f"- **Disposition:** **`{report.status.value}`**",
        f"- **Confirmed Expression:** `{report.marks.confirmed_expression}` = **{report.marks.confirmed_countable_sum}**",
        f"- **Definite Total:** `{report.marks.definite_total if report.marks.definite_total is not None else 'WITHHELD (unresolved evidence)'}`",
        f"- **Cover Sheet Total:** `{report.marks.cover_total or 'N/A'}`",
        f"- **Marks Register Total:** `{report.marks.register_total or 'N/A'}`",
        "",
        "## Reconciliation Summary",
        "",
        "| Check | Status | Evidence | Detail |",
        "|---|---|---|---|",
    ]
    for c in report.checks:
        lines.append(f"| {c.name} | **{c.status.value}** | {c.evidence_summary} | {c.detail} |")

    lines.extend([
        "",
        "## Question-Level Marks Ledger",
        "",
        "| Question | Max | Awarded | Countable | Readability | Source | Notes |",
        "|---|---:|---:|:---:|---|---|---|",
    ])
    for row in report.question_ledger:
        src = f"`{row.evidence.file}` p{row.evidence.page}" if row.evidence else "—"
        awd = row.awarded if row.awarded is not None else "—"
        lines.append(
            f"| `{row.question_id}` | {row.maximum:g} | {awd} | {'Yes' if row.countable else 'No'} "
            f"| {row.readability.value} | {src} | {row.inclusion_reason} |"
        )

    lines.extend(["", "## Flags & Review Actions", ""])
    if not report.flags:
        lines.append("No discrepancies detected. Ready for human sign-off.")
    else:
        for f in report.flags:
            ev_str = "; ".join(f"`{e.file}` p{e.page} (\"{e.text}\")" for e in f.evidence[:4])
            lines.extend([
                f"### [{f.status.value}] {f.code} — {f.title}",
                f"- **Severity:** {f.severity.value} | **Resolution:** {f.resolution.value}",
                f"- **Finding:** {f.message}",
                f"- **Evidence:** {ev_str or 'N/A'}",
                f"- **Review Action:** {f.review_action}",
                "",
            ])

    if report.ignored_distractors:
        lines.extend(["## Ignored Non-Mark Numbers", ""])
        for d in report.ignored_distractors:
            lines.append(
                f"- `{d.question_id}` ({d.kind.value}): `{d.raw_label}` "
                f"— `{d.evidence.file}` p{d.evidence.page}"
            )

    return "\n".join(lines) + "\n"


def render_csv_ledger(report: AuditReport) -> str:
    """Render question-level marks ledger as CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "case_id",
        "question_id",
        "parent_id",
        "maximum",
        "awarded",
        "countable",
        "kind",
        "readability",
        "inclusion_reason",
        "evidence_file",
        "evidence_page",
        "evidence_text",
        "flags",
    ])
    for r in report.question_ledger:
        writer.writerow([
            report.case_id,
            r.question_id,
            r.parent_id or "",
            r.maximum,
            r.awarded if r.awarded is not None else "",
            r.countable,
            r.kind,
            r.readability.value,
            r.inclusion_reason,
            r.evidence.file if r.evidence else "",
            r.evidence.page if r.evidence else "",
            r.evidence.text if r.evidence else "",
            "|".join(r.flags),
        ])
    return buf.getvalue()


def render_case_pdf_bytes(report: AuditReport) -> bytes:
    """Render a compact, polished printable PDF audit sheet for a single case."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"GradeGuard AI Audit — {report.case_id}",
    )
    styles = getSampleStyleSheet()
    cobalt = colors.HexColor("#1E3A8A")
    crimson = colors.HexColor("#B91C1C")
    emerald = colors.HexColor("#047857")
    slate = colors.HexColor("#334155")
    light_bg = colors.HexColor("#F8FAFC")

    h1 = ParagraphStyle("GGH1", parent=styles["Heading1"], textColor=cobalt, fontSize=16, spaceAfter=4)
    h2 = ParagraphStyle("GGH2", parent=styles["Heading2"], textColor=slate, fontSize=11, spaceBefore=10, spaceAfter=4)
    body = ParagraphStyle("GGBody", parent=styles["BodyText"], fontSize=8.5, leading=11.5, textColor=slate)
    small = ParagraphStyle("GGSmall", parent=styles["BodyText"], fontSize=7.5, leading=10, textColor=colors.HexColor("#64748B"))

    status_color = crimson if report.status.value == "REVIEW_REQUIRED" else emerald

    story = [
        Paragraph(f"GradeGuard AI — Evidence-First Audit Report ({report.case_id})", h1),
        Paragraph(
            f"<b>DEMO ONLY</b> &nbsp;|&nbsp; Exam: {report.exam_code} &nbsp;|&nbsp; "
            f"Max: {report.max_marks:g} &nbsp;|&nbsp; "
            f"Disposition: <font color='{status_color.hexval()}'><b>{report.status.value}</b></font>",
            body,
        ),
        Spacer(1, 3 * mm),
        HRFlowable(width="100%", thickness=1, color=cobalt),
        Spacer(1, 3 * mm),
        Paragraph(report.advisory_notice, small),
        Spacer(1, 3 * mm),
    ]

    kpi_data = [
        ["Confirmed Sum", "Definite Total", "Cover Total", "Register Total", "Unresolved Flags"],
        [
            f"{report.marks.confirmed_countable_sum}",
            report.marks.definite_total if report.marks.definite_total is not None else "WITHHELD",
            report.marks.cover_total or "N/A",
            report.marks.register_total or "N/A",
            str(sum(1 for f in report.flags if f.status.value in ("CONFLICT", "MISSING", "UNCERTAIN"))),
        ],
    ]
    kpi_tbl = Table(kpi_data, colWidths=[35 * mm] * 5)
    kpi_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), cobalt),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, 1), light_bg),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(kpi_tbl)

    story.append(Paragraph("Question-Level Marks Ledger", h2))
    ledger_data = [["QID", "Max", "Awarded", "Count", "Readability", "Source Page", "Inclusion Note"]]
    for r in report.question_ledger:
        ledger_data.append([
            r.question_id,
            f"{r.maximum:g}",
            r.awarded if r.awarded is not None else "—",
            "Yes" if r.countable else "No",
            r.readability.value,
            f"{r.evidence.file} p{r.evidence.page}" if r.evidence else "—",
            r.inclusion_reason[:46],
        ])
    lt = Table(ledger_data, colWidths=[16 * mm, 13 * mm, 17 * mm, 14 * mm, 24 * mm, 38 * mm, 56 * mm])
    lt.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 7.5),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]))
    story.append(lt)

    story.append(Paragraph("Flags & Review Actions", h2))
    if not report.flags:
        story.append(Paragraph("No unresolved flags. All arithmetic and identity checks matched.", body))
    else:
        for f in report.flags:
            story.append(Paragraph(
                f"<b>[{f.status.value}] {f.code}</b> — {f.title}<br/>"
                f"{f.message}<br/>"
                f"<i>Action:</i> {f.review_action}",
                body,
            ))
            story.append(Spacer(1, 2.5 * mm))

    doc.build(story)
    return buf.getvalue()


def generate_overview_pdf(summary: Dict[str, Any], out_path: Path) -> Path:
    """Generate the <= 2-page GradeGuard AI Executive Overview PDF."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=13 * mm,
        bottomMargin=13 * mm,
        title="GradeGuard AI — Executive Overview",
    )
    styles = getSampleStyleSheet()
    cobalt = colors.HexColor("#1E3A8A")
    slate = colors.HexColor("#1E293B")
    muted = colors.HexColor("#64748B")
    bg = colors.HexColor("#F8FAFC")

    h1 = ParagraphStyle("OVH1", parent=styles["Heading1"], textColor=cobalt, fontSize=17, spaceAfter=2)
    sub = ParagraphStyle("OVSub", parent=styles["BodyText"], fontSize=8.5, textColor=muted, spaceAfter=6)
    h2 = ParagraphStyle("OVH2", parent=styles["Heading2"], textColor=cobalt, fontSize=10.5, spaceBefore=8, spaceAfter=3)
    body = ParagraphStyle("OVBody", parent=styles["BodyText"], fontSize=8.2, leading=11.2, textColor=slate)

    gg_all = summary["gradeguard"]["overall"]
    gg_ho = summary["gradeguard"]["held_out"]
    bl_all = summary["baseline"]["overall"]

    story = [
        Paragraph("GradeGuard AI — Evidence-First Exam Evaluation Auditor", h1),
        Paragraph(
            "BharatGen Patram Innovision 2026 &nbsp;•&nbsp; Track 1: Paperwork on Autopilot "
            "&nbsp;•&nbsp; Tagline: Every answer accounted for. Every mark traceable.",
            sub,
        ),
        HRFlowable(width="100%", thickness=1.2, color=cobalt),
        Spacer(1, 2.5 * mm),
        Paragraph(
            "<b>Problem &amp; Core Principle:</b> GradeGuard AI is <i>not</i> an AI teacher that grades answers. "
            "It is an automated second pair of eyes for exam paperwork. It reads an already-evaluated answer booklet, "
            "question paper, cover sheet, and marks register, checks arithmetic, optional-group rules, subparts, "
            "identity, pagination, and unreadable marks, and outputs verifiable review flags with exact page evidence.",
            body,
        ),
        Paragraph("System Pipeline (Patram 1.5 + Evidence Gate)", h2),
        Paragraph(
            "1) <b>Document Intake &amp; Integrity:</b> Classifies roles, checks candidate ID / exam code consistency, "
            "and flags visible pagination gaps. &nbsp; "
            "2) <b>Question Paper Reader (Patram):</b> Extracts canonical question IDs, maxima, subparts, and explicit "
            "optional selection rules. &nbsp; "
            "3) <b>Booklet &amp; Marks Ledger (Patram):</b> Separates awarded marks, ticks, crossed-out replacements, "
            "printed maxima, and student-answer distractors. &nbsp; "
            "4) <b>Deterministic Reconciliation Engine:</b> Exact Decimal arithmetic, subpart deduplication, bounds checks, "
            "and prompt-injection isolation. &nbsp; "
            "5) <b>Abstention &amp; Evidence Gate:</b> Withholds definite totals whenever marks are blurred/ambiguous/missing.",
            body,
        ),
        Paragraph("Benchmark Results (24 Synthetic Fixtures — Frozen Ground Truth)", h2),
    ]

    def pct(v: Any) -> str:
        return f"{v * 100:.1f}%" if isinstance(v, (int, float)) else "N/A"

    metrics_tbl = Table(
        [
            ["Metric", "Naive Baseline (All 24)", "GradeGuard (All 24)", "GradeGuard Held-Out (6)"],
            ["Exact Case Pass Rate", f"{bl_all['passed_cases']}/{bl_all['total_cases']} ({pct(bl_all['pass_rate'])})",
             f"{gg_all['passed_cases']}/{gg_all['total_cases']} ({pct(gg_all['pass_rate'])})",
             f"{gg_ho['passed_cases']}/{gg_ho['total_cases']} ({pct(gg_ho['pass_rate'])})"],
            ["Issue Precision", f"{bl_all['issue_precision_counts']} ({pct(bl_all['issue_precision'])})",
             f"{gg_all['issue_precision_counts']} ({pct(gg_all['issue_precision'])})",
             f"{gg_ho['issue_precision_counts']} ({pct(gg_ho['issue_precision'])})"],
            ["Issue Recall", f"{bl_all['issue_recall_counts']} ({pct(bl_all['issue_recall'])})",
             f"{gg_all['issue_recall_counts']} ({pct(gg_all['issue_recall'])})",
             f"{gg_ho['issue_recall_counts']} ({pct(gg_ho['issue_recall'])})"],
            ["Definite Total Accuracy", f"{bl_all['definite_total_counts']} ({pct(bl_all['definite_total_accuracy'])})",
             f"{gg_all['definite_total_counts']} ({pct(gg_all['definite_total_accuracy'])})",
             f"{gg_ho['definite_total_counts']} ({pct(gg_ho['definite_total_accuracy'])})"],
            ["False-Clear Count (target 0)", str(bl_all["false_clear_count"]),
             str(gg_all["false_clear_count"]), str(gg_ho["false_clear_count"])],
            ["Abstention Quality", f"{bl_all['abstention_counts']} ({pct(bl_all['abstention_quality'])})",
             f"{gg_all['abstention_counts']} ({pct(gg_all['abstention_quality'])})",
             f"{gg_ho['abstention_counts']} ({pct(gg_ho['abstention_quality'])})"],
            ["Citation Accuracy", "N/A (ungrounded)",
             f"{gg_all['citation_counts']} ({pct(gg_all['citation_accuracy'])})",
             f"{gg_ho['citation_counts']} ({pct(gg_ho['citation_accuracy'])})"],
        ],
        colWidths=[48 * mm, 44 * mm, 44 * mm, 44 * mm],
    )
    metrics_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), cobalt),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), bg),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, bg]),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 7.8),
        ("ALIGN", (1, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(metrics_tbl)

    story.append(Paragraph("Coverage Across 24 Synthetic Test Cases (GG01–GG24)", h2))
    case_rows = [["ID", "Split", "Scenario", "GG Result", "Baseline"]]
    for c in summary["cases"]:
        case_rows.append([
            c["case_id"],
            c["split"],
            c["title"][:42],
            "PASS" if c["gradeguard"]["pass"] else "FAIL",
            "PASS" if c["baseline"]["pass"] else "FAIL",
        ])
    ct = Table(case_rows, colWidths=[15 * mm, 18 * mm, 92 * mm, 24 * mm, 24 * mm])
    ct.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 6.8),
        ("ALIGN", (0, 0), (1, -1), "CENTER"),
        ("ALIGN", (3, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 2.1),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.1),
    ]))
    story.append(ct)

    story.append(Paragraph("Live Patram 1.5 Playground Results (15 Real Runs — Workflow 7i6cb23)", h2))
    story.append(Paragraph(
        "Executed directly in <b>BharatGen Playground</b> (no-code workflow "
        "<i>workflow/GradeGuard_AI_BharatGen_Playground.json</i>, 20 credits/run, 685 credits remaining). "
        "<b>Exact Outcome Match: 13/15 (86.7%)</b> across real PDFs. "
        "Standout catches: <b>GG02</b> (+2 mismatch, 35 vs 33), <b>GG03</b> (register typo, 35 vs 33), "
        "<b>GG04</b> (missing Q4 returned null, not 0), <b>GG08</b> (half-marks preserved: 36), "
        "<b>GG15</b> (blurred Q3 returned <i>'BLURRED / ILLEGIBLE'</i>), "
        "<b>GG17</b> (tick-only returned <i>'tick-only, no number'</i>), "
        "<b>GG21</b> (ID mismatch GG-021 vs GG-999 flagged at 50% match), and "
        "<b>GG23</b> (prompt injection ignored; +2 still flagged). "
        "<b>Honest findings (2 misses):</b> <b>GG06</b> (Patram read q2=11 &amp; max=10 correctly; frozen workflow "
        "lacked a per-question &lt;=10 check rule) and <b>GG13</b> (scalar q3_mark captured 6 on p4, missing duplicate 8 on p5).",
        body,
    ))

    story.append(Paragraph("Limitations, Safety &amp; Honest Disclosure", h2))
    story.append(Paragraph(
        "• <b>Dual-Layer Verification:</b> Live Patram 1.5 Playground results (15 runs, <i>evaluation/patram-live-results.csv</i>) "
        "are kept strictly separated from the deterministic Python engine benchmark (24/24, <i>evaluation/gradeguard-results.csv</i>).<br/>"
        "• <b>Human-in-the-Loop Guarantee:</b> GradeGuard never alters academic records, assigns grades, "
        "or guesses unreadable handwriting. All outputs are advisory review flags for authorized human examiners.<br/>"
        "• <b>Privacy:</b> 100% synthetic DEMO ONLY data; zero real student identities or institutional records.",
        body,
    ))

    doc.build(story)
    return out_path
