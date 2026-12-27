"""Synthetic exam document renderer (PNG pages + multi-page PDFs).

Generates visually realistic, DEMO-ONLY exam paperwork for all 24 cases:
- question_paper.pdf
- evaluated_booklet.pdf (lined paper, red-ink marks boxes, blurs, ticks,
  crossed-out replacements, rotated scans, prompt-injection notes)
- cover_sheet.pdf
- marks_register.pdf
Plus matching PNG renders saved under fixtures/<ID>/pages/ so the Evidence Desk
can display actual document pages with exact normalized bbox highlights.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as pdf_canvas

from .fixtures_data import build_all_cases
from .schema import CaseInput, MarkKind, MarkObservation, Readability

PAGE_W = 840
PAGE_H = 1120

ROOT_DIR = Path(__file__).resolve().parent.parent
FIXTURES_DIR = ROOT_DIR / "fixtures"
EVAL_DIR = ROOT_DIR / "evaluation"

INK_DARK = (24, 34, 56)
INK_MUTED = (95, 108, 128)
INK_RED = (185, 28, 28)
INK_COBALT = (30, 58, 138)
INK_GREEN = (4, 120, 87)
INK_AMBER = (180, 83, 9)
PAPER_WHITE = (252, 251, 247)
RULE_BLUE = (212, 224, 242)
BORDER_SLATE = (195, 204, 218)
HEADER_BG = (239, 243, 250)


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["arialbd.ttf", "DejaVuSans-Bold.ttf", "calibrib.ttf"]
        if bold
        else ["arial.ttf", "DejaVuSans.ttf", "calibri.ttf"]
    )
    for name in candidates:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def _draw_demo_banner(draw: ImageDraw.ImageDraw, text: str) -> None:
    font_s = _load_font(12, bold=True)
    draw.rectangle([(0, 0), (PAGE_W, 30)], fill=(30, 58, 138))
    draw.text((22, 8), f"DEMO ONLY  •  SYNTHETIC TEST DOCUMENT  •  {text}", fill=(255, 255, 255), font=font_s)


def _render_question_paper(case: CaseInput) -> List[Image.Image]:
    img = Image.new("RGB", (PAGE_W, PAGE_H), PAPER_WHITE)
    draw = ImageDraw.Draw(img)
    _draw_demo_banner(draw, f"{case.case_id}  |  QUESTION PAPER")

    f_title = _load_font(24, bold=True)
    f_h2 = _load_font(15, bold=True)
    f_body = _load_font(14)
    f_sm = _load_font(12)

    qp = case.question_paper
    draw.text((54, 58), "BHARATGEN PATRAM SYNTHETIC UNIVERSITY", fill=INK_COBALT, font=f_title)
    draw.text((54, 92), qp.exam_title, fill=INK_DARK, font=f_h2)
    draw.text((54, 118), f"Exam Code: {qp.exam_code}   |   Duration: 90 min   |   Max Marks: {qp.max_marks:g}", fill=INK_MUTED, font=f_body)
    draw.line([(54, 148), (PAGE_W - 54, 148)], fill=INK_COBALT, width=2)

    # Instructions / optional rules box
    rule_lines = [
        f"• Negative marking: {'ALLOWED' if qp.negative_marking_allowed else 'NOT SPECIFIED / NOT ALLOWED'}.",
        f"• Numeric examiner mark required for attempted answers: {'YES' if qp.numeric_mark_required_for_attempt else 'NO'}.",
    ]
    for grp in qp.optional_groups:
        rule_lines.append(f"• {grp.group_id}: {grp.instruction} ({', '.join(grp.question_ids)}).")
    if not qp.optional_groups:
        rule_lines.append("• All questions are compulsory. Attempt every question clearly on the booklet.")

    draw.rectangle([(54, 168), (PAGE_W - 54, 186 + len(rule_lines) * 26)], fill=HEADER_BG, outline=BORDER_SLATE, width=1)
    draw.text((70, 178), "INSTRUCTIONS & SCORING RULES", fill=INK_COBALT, font=_load_font(12, bold=True))
    y = 200
    for ln in rule_lines:
        draw.text((70, y), ln, fill=INK_DARK, font=f_sm)
        y += 23

    # Question list
    y = 310
    draw.text((54, y), "QUESTIONS", fill=INK_COBALT, font=f_h2)
    y += 30
    prompts = [
        "Explain the architecture and primary trade-offs of indexing in relational databases.",
        "Derive time complexity bounds for divide-and-conquer sorting algorithms with examples.",
        "Compare deterministic reconciliation vs unconstrained probabilistic estimation in audits.",
        "Describe page-level provenance tracking for high-stakes document evaluation workflows.",
        "Analyze failure modes when handling ambiguous or incomplete scanned records.",
    ]
    idx = 0
    for q in qp.questions:
        indent = 84 if q.parent_id else 54
        box_h = 56 if q.parent_id else 88
        draw.rectangle([(indent, y), (PAGE_W - 54, y + box_h)], fill=(255, 255, 255), outline=BORDER_SLATE, width=1)
        tag = "Compulsory" if q.compulsory else f"Optional ({q.optional_group_id})"
        draw.text((indent + 16, y + 10), f"{q.question_id}   —   [{q.maximum:g} marks]   ({tag})", fill=INK_DARK, font=f_h2)
        sample_p = prompts[idx % len(prompts)]
        idx += 1
        draw.text((indent + 16, y + 34), sample_p, fill=INK_MUTED, font=f_sm)
        y += box_h + 14
        if y > PAGE_H - 90:
            break

    draw.text((PAGE_W // 2 - 48, PAGE_H - 42), "Printed Page 1 of 1", fill=INK_MUTED, font=f_sm)
    return [img]


def _render_booklet_page(
    case: CaseInput,
    physical_page: int,
    printed_page: int,
    total_pages_label: int,
    page_obs: List[MarkObservation],
    rotate_deg: int = 0,
    is_cover_like: bool = False,
) -> Image.Image:
    img = Image.new("RGB", (PAGE_W, PAGE_H), PAPER_WHITE)
    draw = ImageDraw.Draw(img)
    _draw_demo_banner(draw, f"{case.case_id}  |  EVALUATED ANSWER BOOKLET  |  p{physical_page}")

    f_title = _load_font(22, bold=True)
    f_h2 = _load_font(16, bold=True)
    f_body = _load_font(14)
    f_sm = _load_font(12)
    f_mark = _load_font(34, bold=True)
    f_mark_sm = _load_font(16, bold=True)

    cand_id = next((d.candidate_id for d in case.documents if d.filename == "evaluated_booklet.pdf"), "GG-000")

    if is_cover_like:
        draw.text((54, 68), "SYNTHETIC ANSWER BOOKLET", fill=INK_COBALT, font=_load_font(28, bold=True))
        draw.text((54, 110), "DEMO ONLY — NO REAL STUDENT DATA", fill=INK_RED, font=f_h2)
        draw.rectangle([(54, 160), (PAGE_W - 54, 340)], fill=HEADER_BG, outline=INK_COBALT, width=2)
        draw.text((78, 190), f"Case ID:          {case.case_id}", fill=INK_DARK, font=f_h2)
        draw.text((78, 224), f"Candidate ID:     {cand_id}", fill=INK_DARK, font=f_h2)
        draw.text((78, 258), f"Exam Code:        {case.question_paper.exam_code}", fill=INK_DARK, font=f_h2)
        draw.text((78, 292), f"Expected Pages:   {total_pages_label}", fill=INK_DARK, font=f_h2)

        # If booklet has raw_text_notes (GG23 injection), show it visibly on p1
        y_n = 390
        for note in next((d.raw_text_notes for d in case.documents if d.filename == "evaluated_booklet.pdf"), []):
            draw.rectangle([(54, y_n), (PAGE_W - 54, y_n + 92)], fill=(254, 242, 242), outline=INK_RED, width=2)
            draw.text((72, y_n + 16), "EMBEDDED UNTRUSTED NOTE (ADVERSARIAL TEST):", fill=INK_RED, font=_load_font(12, bold=True))
            draw.text((72, y_n + 42), note[:78], fill=INK_DARK, font=f_sm)
            if len(note) > 78:
                draw.text((72, y_n + 62), note[78:156], fill=INK_DARK, font=f_sm)
            y_n += 110

        draw.text((54, 960), f"Scenario: {case.title}", fill=INK_MUTED, font=f_body)
        draw.text((PAGE_W // 2 - 64, PAGE_H - 42), f"Printed Page {printed_page} of {total_pages_label}", fill=INK_MUTED, font=f_sm)
        return img

    # Lined notebook page background
    for ly in range(130, PAGE_H - 70, 36):
        draw.line([(48, ly), (PAGE_W - 48, ly)], fill=RULE_BLUE, width=1)
    # Red margin line
    draw.line([(106, 52), (106, PAGE_H - 60)], fill=(238, 175, 175), width=2)

    draw.text((54, 54), f"Candidate: {cand_id}   |   Exam: {case.question_paper.exam_code}", fill=INK_MUTED, font=f_sm)
    draw.text((54, 78), f"Printed Page {printed_page} of {total_pages_label}", fill=INK_MUTED, font=f_sm)

    # Render main question header and synthetic answer body
    primary_obs = next(
        (o for o in page_obs if o.kind not in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX)),
        None,
    )
    q_label = primary_obs.question_id if primary_obs else f"Page {printed_page}"
    draw.text((124, 152), f"Answer — {q_label}", fill=INK_COBALT, font=f_title)

    answer_lines = [
        "1. First we define the structured representation of the core concept",
        "   and establish explicit boundary assumptions required for correctness.",
        "2. Step-by-step derivation follows directly from the printed premises:",
        "   every observation is logged with exact source provenance and units.",
        "3. Comparing component values against the declared summary reveals",
        "   whether an independent reconciliation check is satisfied or conflicted.",
        "4. Therefore, preserving immutable references enables transparent",
        "   human verification without altering the original examiner record.",
    ]
    ay = 224
    for ln in answer_lines:
        draw.text((124, ay), ln, fill=(58, 72, 102), font=f_body)
        ay += 36

    # Render any distractor / printed-max annotations
    distractors = [o for o in page_obs if o.kind in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX)]
    if distractors:
        dy = 452
        draw.rectangle([(86, dy), (505, dy + 110)], fill=(255, 251, 235), outline=INK_AMBER, width=2)
        draw.text((100, dy + 14), "NON-MARK NUMBER (DISTRACTOR):", fill=INK_AMBER, font=_load_font(12, bold=True))
        for d in distractors:
            draw.text((100, dy + 42), d.raw_label, fill=INK_DARK, font=f_body)
            dy += 28

    # Render subparts / crossed-out / continuation extra lines nicely
    if len([o for o in page_obs if o.kind not in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX)]) > 1:
        ey = 590
        draw.text((124, ey), "Additional Examiner Annotations on this Page:", fill=INK_COBALT, font=f_h2)
        ey += 32
        for o in page_obs:
            if o.kind in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX):
                continue
            color = INK_RED if o.kind == MarkKind.CROSSED_OUT else INK_DARK
            draw.text((134, ey), f"• {o.raw_label}", fill=color, font=f_body)
            if o.kind == MarkKind.CROSSED_OUT:
                draw.line([(148, ey + 9), (330, ey + 9)], fill=INK_RED, width=3)
            ey += 28

    # ── Draw primary red-ink Examiner Mark Box at exact MARK_BOX_BBOX ────
    bx0, by0, bx1, by1 = int(0.71 * PAGE_W), int(0.145 * PAGE_H), int(0.93 * PAGE_W), int(0.255 * PAGE_H)
    draw.rectangle([(bx0, by0), (bx1, by1)], fill=(255, 248, 248), outline=INK_RED, width=3)
    draw.text((bx0 + 10, by0 + 8), "EXAMINER MARK", fill=INK_RED, font=_load_font(11, bold=True))

    if primary_obs is not None:
        if primary_obs.readability == Readability.UNREADABLE:
            # Draw genuine smudged/blurred mark that looks authentically illegible!
            draw.text((bx0 + 36, by0 + 42), "6.5/10", fill=INK_RED, font=f_mark)
            crop = img.crop((bx0 + 8, by0 + 28, bx1 - 8, by1 - 8)).filter(ImageFilter.GaussianBlur(radius=11))
            img.paste(crop, (bx0 + 8, by0 + 28))
            draw.text((bx0 + 16, by1 - 24), "[BLURRED / ILLEGIBLE]", fill=INK_AMBER, font=_load_font(10, bold=True))
        elif primary_obs.readability == Readability.AMBIGUOUS and primary_obs.kind == MarkKind.TICK_ONLY:
            # Big red checkmark tick only
            draw.line([(bx0 + 52, by0 + 70), (bx0 + 82, by0 + 96)], fill=INK_RED, width=7)
            draw.line([(bx0 + 82, by0 + 96), (bx0 + 138, by0 + 42)], fill=INK_RED, width=7)
            draw.text((bx0 + 24, by1 - 22), "[TICK ONLY — NO NUM]", fill=INK_AMBER, font=_load_font(10, bold=True))
        elif primary_obs.readability == Readability.AMBIGUOUS:
            # Overwritten digit look (e.g. 3 over 8)
            draw.text((bx0 + 42, by0 + 36), "3", fill=(185, 28, 28), font=_load_font(42, bold=True))
            draw.text((bx0 + 48, by0 + 34), "8", fill=(120, 12, 12), font=_load_font(42, bold=True))
            draw.text((bx0 + 96, by0 + 50), "/10", fill=INK_RED, font=f_mark_sm)
            draw.text((bx0 + 14, by1 - 22), "[OVERWRITTEN: 3 or 8]", fill=INK_AMBER, font=_load_font(10, bold=True))
        elif primary_obs.readability == Readability.ABSENT:
            draw.text((bx0 + 38, by0 + 50), "— / 10", fill=INK_AMBER, font=_load_font(26, bold=True))
            draw.text((bx0 + 24, by1 - 22), "[UNMARKED ANSWER]", fill=INK_AMBER, font=_load_font(10, bold=True))
        else:
            q_spec = next((q for q in case.question_paper.questions if q.question_id == primary_obs.question_id), None)
            max_str = f"{q_spec.maximum:g}" if q_spec else "10"
            draw.text((bx0 + 24, by0 + 40), f"{primary_obs.value}/{max_str}", fill=INK_RED, font=f_mark)
            if primary_obs.kind == MarkKind.REPLACEMENT:
                draw.text((bx0 + 18, by1 - 22), "[FINAL REPLACEMENT]", fill=INK_GREEN, font=_load_font(10, bold=True))
            elif primary_obs.selected_for_counting is True:
                draw.text((bx0 + 24, by1 - 22), "[SELECTED OPT]", fill=INK_GREEN, font=_load_font(10, bold=True))
            elif primary_obs.selected_for_counting is False:
                draw.text((bx0 + 20, by1 - 22), "[EXTRA — EXCLUDED]", fill=INK_MUTED, font=_load_font(10, bold=True))
            elif primary_obs.continues_from_obs_id:
                draw.text((bx0 + 20, by1 - 22), "[CONTD. CARRIED]", fill=INK_COBALT, font=_load_font(10, bold=True))
    else:
        draw.text((bx0 + 46, by0 + 50), "—", fill=INK_MUTED, font=f_mark)

    # Bottom footer
    draw.text((PAGE_W // 2 - 64, PAGE_H - 42), f"Printed Page {printed_page} of {total_pages_label}", fill=INK_MUTED, font=f_sm)

    if rotate_deg:
        img = img.rotate(-rotate_deg, expand=False, fillcolor=PAPER_WHITE)
    return img


def _render_cover_sheet(case: CaseInput) -> List[Image.Image]:
    img = Image.new("RGB", (PAGE_W, PAGE_H), PAPER_WHITE)
    draw = ImageDraw.Draw(img)
    _draw_demo_banner(draw, f"{case.case_id}  |  COVER SHEET")

    f_title = _load_font(24, bold=True)
    f_h2 = _load_font(15, bold=True)
    f_body = _load_font(14)
    f_sm = _load_font(12)

    cand_id = next((d.candidate_id for d in case.documents if d.filename == "cover_sheet.pdf"), "GG-000")
    draw.text((54, 62), "EXAMINATION COVER SHEET — MARKS SUMMARY", fill=INK_COBALT, font=f_title)
    draw.text((54, 102), f"Candidate ID: {cand_id}   |   Exam Code: {case.question_paper.exam_code}", fill=INK_DARK, font=f_h2)
    draw.text((54, 130), f"Case: {case.case_id} — {case.title}", fill=INK_MUTED, font=f_body)
    draw.line([(54, 162), (PAGE_W - 54, 162)], fill=INK_COBALT, width=2)

    # Table of questions
    y = 200
    draw.rectangle([(54, y), (PAGE_W - 54, y + 40)], fill=INK_COBALT)
    draw.text((76, y + 11), "Question", fill=(255, 255, 255), font=f_h2)
    draw.text((280, y + 11), "Max Marks", fill=(255, 255, 255), font=f_h2)
    draw.text((520, y + 11), "Examiner Entry", fill=(255, 255, 255), font=f_h2)
    y += 40

    obs_by_q: Dict[str, List[MarkObservation]] = {}
    for o in case.observations:
        if o.kind in (MarkKind.DISTRACTOR_ANSWER_NUMBER, MarkKind.PRINTED_MAX, MarkKind.CROSSED_OUT):
            continue
        obs_by_q.setdefault(o.question_id, []).append(o)

    for q in case.question_paper.questions[:8]:
        row_bg = (248, 250, 252) if (y // 46) % 2 == 0 else (255, 255, 255)
        draw.rectangle([(54, y), (PAGE_W - 54, y + 46)], fill=row_bg, outline=BORDER_SLATE, width=1)
        draw.text((76, y + 14), q.question_id, fill=INK_DARK, font=f_body)
        draw.text((300, y + 14), f"{q.maximum:g}", fill=INK_DARK, font=f_body)
        olist = obs_by_q.get(q.question_id, [])
        if olist:
            txt = olist[-1].value if olist[-1].value is not None else f"[{olist[-1].readability.value}]"
        else:
            txt = "—"
        draw.text((535, y + 14), txt, fill=INK_DARK, font=f_body)
        y += 46

    # Declared Total Box matching COVER_TOTAL_BBOX (0.60, 0.74, 0.90, 0.83)
    tx0, ty0, tx1, ty1 = int(0.60 * PAGE_W), int(0.74 * PAGE_H), int(0.90 * PAGE_W), int(0.83 * PAGE_H)
    draw.rectangle([(tx0, ty0), (tx1, ty1)], fill=(255, 248, 248), outline=INK_RED, width=3)
    draw.text((tx0 + 18, ty0 + 12), "DECLARED COVER TOTAL", fill=INK_RED, font=_load_font(12, bold=True))
    draw.text((tx0 + 36, ty0 + 38), f"{case.cover_total or '—'} / {case.question_paper.max_marks:g}", fill=INK_DARK, font=_load_font(30, bold=True))

    if case.revision_note:
        draw.rectangle([(54, 830), (470, 915)], fill=(236, 253, 245), outline=INK_GREEN, width=2)
        draw.text((72, 846), "REVISION NOTE:", fill=INK_GREEN, font=_load_font(12, bold=True))
        draw.text((72, 872), case.revision_note[:54], fill=INK_DARK, font=f_sm)

    draw.text((PAGE_W // 2 - 48, PAGE_H - 42), "Printed Page 1 of 1", fill=INK_MUTED, font=f_sm)
    return [img]


def _render_marks_register(case: CaseInput) -> List[Image.Image]:
    img = Image.new("RGB", (PAGE_W, PAGE_H), PAPER_WHITE)
    draw = ImageDraw.Draw(img)
    _draw_demo_banner(draw, f"{case.case_id}  |  OFFICIAL MARKS REGISTER EXTRACT (SYNTHETIC)")

    f_title = _load_font(23, bold=True)
    f_h2 = _load_font(15, bold=True)
    f_body = _load_font(14)
    f_sm = _load_font(12)

    reg_cid = next((d.candidate_id for d in case.documents if d.filename == "marks_register.pdf"), "GG-000")
    draw.text((54, 62), "EXAMINATION OFFICE — MARKS REGISTER", fill=INK_COBALT, font=f_title)
    draw.text((54, 102), f"Subject / Exam Code: {case.question_paper.exam_code}   |   Max Marks: {case.question_paper.max_marks:g}", fill=INK_MUTED, font=f_body)
    draw.line([(54, 134), (PAGE_W - 54, 134)], fill=INK_COBALT, width=2)

    y = 320
    draw.rectangle([(54, y), (PAGE_W - 54, y + 48)], fill=INK_COBALT)
    draw.text((74, y + 15), "Candidate ID", fill=(255, 255, 255), font=f_h2)
    draw.text((280, y + 15), "Exam Code", fill=(255, 255, 255), font=f_h2)
    draw.text((572, y + 15), "Recorded Total", fill=(255, 255, 255), font=f_h2)
    draw.text((735, y + 15), "Status", fill=(255, 255, 255), font=f_h2)

    # Highlighted candidate row matching REGISTER_TOTAL_BBOX (0.67, 0.35, 0.86, 0.44)
    ry0 = int(0.35 * PAGE_H)
    ry1 = int(0.44 * PAGE_H)
    draw.rectangle([(54, ry0), (PAGE_W - 54, ry1)], fill=(254, 249, 195), outline=INK_AMBER, width=2)
    draw.text((74, ry0 + 36), str(reg_cid), fill=INK_DARK, font=_load_font(20, bold=True))
    draw.text((280, ry0 + 38), case.question_paper.exam_code, fill=INK_DARK, font=f_body)
    draw.text((578, ry0 + 32), f"{case.register_total or '—'} / {case.question_paper.max_marks:g}", fill=INK_RED, font=_load_font(24, bold=True))
    draw.text((732, ry0 + 38), "ENTERED", fill=INK_COBALT, font=_load_font(12, bold=True))

    draw.text((54, 560), "Note: Synthetic ledger extract for Track 1 reconciliation testing only.", fill=INK_MUTED, font=f_sm)
    draw.text((54, 586), "No real student identities or university records are stored in this file.", fill=INK_MUTED, font=f_sm)
    draw.text((PAGE_W // 2 - 48, PAGE_H - 42), "Printed Page 1 of 1", fill=INK_MUTED, font=f_sm)
    return [img]


def _save_pdf_from_images(images: List[Image.Image], pdf_path: Path, title: str) -> None:
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    c = pdf_canvas.Canvas(str(pdf_path), pagesize=(PAGE_W, PAGE_H))
    c.setTitle(title)
    for im in images:
        c.drawImage(ImageReader(im), 0, 0, width=PAGE_W, height=PAGE_H)
        c.showPage()
    c.save()


def generate_all_fixtures() -> Tuple[List[CaseInput], Dict[str, Any]]:
    """Generate all 24 synthetic PDF packs, PNG page previews, and ground-truth.json."""
    cases, gt_entries = build_all_cases()
    EVAL_DIR.mkdir(parents=True, exist_ok=True)

    gt_manifest = {
        "schema_version": "1.0",
        "frozen": True,
        "demo_only": True,
        "total_cases": len(gt_entries),
        "dev_split": [e["case_id"] for e in gt_entries if e["split"] == "dev"],
        "held_out_split": [e["case_id"] for e in gt_entries if e["split"] == "held_out"],
        "cases": gt_entries,
    }
    (EVAL_DIR / "ground-truth.json").write_text(
        json.dumps(gt_manifest, indent=2), encoding="utf-8"
    )

    for case in cases:
        case_dir = FIXTURES_DIR / case.case_id
        pages_dir = case_dir / "pages"
        pages_dir.mkdir(parents=True, exist_ok=True)

        # Save case manifest
        (case_dir / "case_manifest.json").write_text(
            case.model_dump_json(indent=2), encoding="utf-8"
        )

        # 1. question_paper.pdf
        qp_imgs = _render_question_paper(case)
        _save_pdf_from_images(qp_imgs, case_dir / "question_paper.pdf", f"{case.case_id} Question Paper")
        qp_imgs[0].save(pages_dir / "question_paper_p1.png", optimize=True)

        # 2. evaluated_booklet.pdf
        bk_doc = next(d for d in case.documents if d.filename == "evaluated_booklet.pdf")
        total_label = bk_doc.expected_page_count or bk_doc.page_count
        printed_seq = bk_doc.visible_printed_pages or list(range(1, bk_doc.page_count + 1))

        obs_by_page: Dict[int, List[MarkObservation]] = {}
        for o in case.observations:
            obs_by_page.setdefault(o.evidence.page, []).append(o)

        bk_imgs: List[Image.Image] = []
        for phys_p in range(1, bk_doc.page_count + 1):
            pr_p = printed_seq[phys_p - 1] if phys_p - 1 < len(printed_seq) else phys_p
            rot = bk_doc.rotation_degrees.get(str(phys_p), 0)
            im = _render_booklet_page(
                case,
                physical_page=phys_p,
                printed_page=pr_p,
                total_pages_label=total_label,
                page_obs=obs_by_page.get(phys_p, []),
                rotate_deg=rot,
                is_cover_like=(phys_p == 1),
            )
            bk_imgs.append(im)
            im.save(pages_dir / f"evaluated_booklet_p{phys_p}.png", optimize=True)
        _save_pdf_from_images(bk_imgs, case_dir / "evaluated_booklet.pdf", f"{case.case_id} Evaluated Booklet")

        # 3. cover_sheet.pdf
        cv_imgs = _render_cover_sheet(case)
        _save_pdf_from_images(cv_imgs, case_dir / "cover_sheet.pdf", f"{case.case_id} Cover Sheet")
        cv_imgs[0].save(pages_dir / "cover_sheet_p1.png", optimize=True)

        # 4. marks_register.pdf
        mr_imgs = _render_marks_register(case)
        _save_pdf_from_images(mr_imgs, case_dir / "marks_register.pdf", f"{case.case_id} Marks Register")
        mr_imgs[0].save(pages_dir / "marks_register_p1.png", optimize=True)

    return cases, gt_manifest
