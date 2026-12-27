"""FastAPI backend for GradeGuard AI — Examiner's Audit Desk."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from fastapi import FastAPI, File, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from engine.baseline import run_baseline
from engine.evaluator import run_benchmark
from engine.fixtures_renderer import (
    _render_booklet_page,
    _render_cover_sheet,
    _render_marks_register,
    _render_question_paper,
    _save_pdf_from_images,
)
from engine.patram_importer import parse_patram_bytes
from engine.pdf_reader import analyze_uploaded_pdfs
from engine.reconciler import reconcile_case
from engine.report_generator import (
    render_case_pdf_bytes,
    render_csv_ledger,
    render_markdown_report,
)
from engine.schema import AuditReport, CaseInput, ResolutionState

ROOT_DIR = Path(__file__).resolve().parent
FIXTURES_DIR = ROOT_DIR / "fixtures"
EVAL_DIR = ROOT_DIR / "evaluation"
WORKFLOW_DIR = ROOT_DIR / "workflow"

if os.environ.get("VERCEL"):
    LIVE_CASES_DIR = Path("/tmp/gradeguard_live_cases")
    STATE_FILE = Path("/tmp/gradeguard_demo_resolutions.json")
else:
    LIVE_CASES_DIR = ROOT_DIR / "live_cases"
    STATE_FILE = ROOT_DIR / "evaluation" / "demo_resolutions.json"

app = FastAPI(
    title="GradeGuard AI API",
    version="1.0.0",
    description="Evidence-first exam evaluation auditor (DEMO ONLY synthetic fixtures).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):  # type: ignore[no-untyped-def]
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


class ResolutionRequest(BaseModel):
    flag_id: str
    resolution: ResolutionState
    reviewer_note: str = Field("", max_length=600)


class CustomAuditRequest(BaseModel):
    case: CaseInput


def _load_resolutions() -> Dict[str, Dict[str, Dict[str, Any]]]:
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}


def _save_resolutions(data: Dict[str, Dict[str, Dict[str, Any]]]) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _find_case_dir(case_id: str) -> Path:
    safe_id = Path(case_id).name
    for base in (LIVE_CASES_DIR, FIXTURES_DIR):
        cand = base / safe_id
        if (cand / "case_manifest.json").exists():
            return cand
    raise HTTPException(status_code=404, detail=f"Case '{case_id}' not found.")


def _load_case(case_id: str) -> CaseInput:
    manifest = _find_case_dir(case_id) / "case_manifest.json"
    return CaseInput.model_validate_json(manifest.read_text(encoding="utf-8"))


def _next_live_case_id(prefix: str) -> str:
    LIVE_CASES_DIR.mkdir(parents=True, exist_ok=True)
    existing = [p.name for p in LIVE_CASES_DIR.glob(f"{prefix}-*") if p.is_dir()]
    nums = []
    for name in existing:
        try:
            nums.append(int(name.split("-")[-1]))
        except ValueError:
            pass
    nxt = (max(nums) + 1) if nums else 1
    return f"{prefix}-{nxt:03d}"


def _persist_live_case(case: CaseInput, uploaded_pdfs: Optional[List[tuple[str, bytes]]] = None) -> Path:
    cdir = LIVE_CASES_DIR / case.case_id
    pages_dir = cdir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    (cdir / "case_manifest.json").write_text(case.model_dump_json(indent=2), encoding="utf-8")

    uploaded_names = set()
    if uploaded_pdfs:
        for fname, raw in uploaded_pdfs:
            safe_name = Path(fname).name
            (cdir / safe_name).write_bytes(raw)
            uploaded_names.add(safe_name)

    # Render clean PNG preview pages + PDFs for any non-uploaded documents
    try:
        qp_imgs = _render_question_paper(case)
        qp_imgs[0].save(pages_dir / "question_paper_p1.png", optimize=True)
        if "question_paper.pdf" not in uploaded_names and not (cdir / "question_paper.pdf").exists():
            _save_pdf_from_images(qp_imgs, cdir / "question_paper.pdf", f"{case.case_id} Question Paper")

        cv_imgs = _render_cover_sheet(case)
        cv_imgs[0].save(pages_dir / "cover_sheet_p1.png", optimize=True)
        if "cover_sheet.pdf" not in uploaded_names and not (cdir / "cover_sheet.pdf").exists():
            _save_pdf_from_images(cv_imgs, cdir / "cover_sheet.pdf", f"{case.case_id} Cover Sheet")

        mr_imgs = _render_marks_register(case)
        mr_imgs[0].save(pages_dir / "marks_register_p1.png", optimize=True)
        if "marks_register.pdf" not in uploaded_names and not (cdir / "marks_register.pdf").exists():
            _save_pdf_from_images(mr_imgs, cdir / "marks_register.pdf", f"{case.case_id} Marks Register")

        obs_by_page: Dict[int, list] = {}
        for o in case.observations:
            obs_by_page.setdefault(o.evidence.page, []).append(o)

        bk_doc = next(
            (d for d in case.documents if d.role.value == "EVALUATED_BOOKLET"),
            case.documents[0] if case.documents else None,
        )
        bk_pages = bk_doc.page_count if bk_doc else 6
        bk_imgs = []
        for phys_p in range(1, min(bk_pages, 8) + 1):
            im = _render_booklet_page(
                case,
                physical_page=phys_p,
                printed_page=phys_p,
                total_pages_label=bk_pages,
                page_obs=obs_by_page.get(phys_p, []),
                is_cover_like=(phys_p == 1 and bk_pages > 1),
            )
            bk_imgs.append(im)
            im.save(pages_dir / f"evaluated_booklet_p{phys_p}.png", optimize=True)
            if bk_doc:
                stem = Path(bk_doc.filename).stem
                im.save(pages_dir / f"{stem}_p{phys_p}.png", optimize=True)

        if bk_imgs and "evaluated_booklet.pdf" not in uploaded_names and not (cdir / "evaluated_booklet.pdf").exists():
            _save_pdf_from_images(bk_imgs, cdir / "evaluated_booklet.pdf", f"{case.case_id} Evaluated Booklet")

        # Ensure every uploaded document stem has at least page-1..page_count PNGs
        for d in case.documents:
            stem = Path(d.filename).stem
            for p in range(1, min(d.page_count, 8) + 1):
                target_png = pages_dir / f"{stem}_p{p}.png"
                if not target_png.exists():
                    if d.role.value == "COVER_SHEET":
                        cv_imgs[0].save(target_png, optimize=True)
                    elif d.role.value == "MARKS_REGISTER":
                        mr_imgs[0].save(target_png, optimize=True)
                    elif d.role.value == "QUESTION_PAPER":
                        qp_imgs[0].save(target_png, optimize=True)
                    elif p - 1 < len(bk_imgs):
                        bk_imgs[p - 1].save(target_png, optimize=True)
    except Exception:
        pass
    return cdir


def _apply_resolutions(report: AuditReport) -> AuditReport:
    all_res = _load_resolutions().get(report.case_id, {})
    for flag in report.flags:
        if flag.flag_id in all_res:
            saved = all_res[flag.flag_id]
            flag.resolution = ResolutionState(saved["resolution"])
            flag.reviewer_note = saved.get("reviewer_note", "")
            flag.resolved_at = saved.get("resolved_at")
    return report


@app.get("/api/health")
def health() -> Dict[str, Any]:
    count = len(list(FIXTURES_DIR.glob("GG*/case_manifest.json")))
    return {"status": "ok", "service": "gradeguard-ai", "fixtures_loaded": count}


@app.get("/api/cases")
def list_cases() -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    manifests = sorted(LIVE_CASES_DIR.glob("*/case_manifest.json"), reverse=True) + sorted(
        FIXTURES_DIR.glob("GG*/case_manifest.json")
    )
    for manifest in manifests:
        case = CaseInput.model_validate_json(manifest.read_text(encoding="utf-8"))
        report = _apply_resolutions(reconcile_case(case))
        unresolved = sum(
            1 for f in report.flags if f.status.value in ("CONFLICT", "MISSING", "UNCERTAIN")
        )
        items.append({
            "case_id": case.case_id,
            "title": case.title,
            "scenario_tag": case.scenario_tag,
            "split": case.split,
            "exam_code": case.question_paper.exam_code,
            "status": report.status.value,
            "confirmed_sum": report.marks.confirmed_countable_sum,
            "definite_total": report.marks.definite_total,
            "cover_total": report.marks.cover_total,
            "register_total": report.marks.register_total,
            "max_marks": report.max_marks,
            "unresolved_flags": unresolved,
            "priority_score": report.priority_score,
            "flag_codes": sorted({f.code for f in report.flags}),
            "has_injection_alert": bool(report.injection_alerts),
        })
    return items


@app.get("/api/cases/{case_id}")
def get_case_detail(case_id: str) -> Dict[str, Any]:
    case = _load_case(case_id)
    report = _apply_resolutions(reconcile_case(case))
    baseline = run_baseline(case)

    gt_entry: Optional[Dict[str, Any]] = None
    gt_path = EVAL_DIR / "ground-truth.json"
    if gt_path.exists():
        gt_data = json.loads(gt_path.read_text(encoding="utf-8"))
        gt_entry = next((g for g in gt_data["cases"] if g["case_id"] == case_id), None)

    return {
        "case": case.model_dump(mode="json"),
        "report": report.model_dump(mode="json"),
        "baseline": baseline,
        "ground_truth": gt_entry,
    }


@app.get("/api/cases/{case_id}/document/{filename}")
def get_document_pdf(case_id: str, filename: str) -> FileResponse:
    safe_name = Path(filename).name
    if not safe_name.endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are served.")
    path = _find_case_dir(case_id) / safe_name
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document not found.")
    return FileResponse(path, media_type="application/pdf", filename=f"{case_id}_{safe_name}")


@app.get("/api/cases/{case_id}/pages/{filename}/{page}")
def get_page_png(case_id: str, filename: str, page: int) -> FileResponse:
    stem = Path(filename).name.replace(".pdf", "")
    cdir = _find_case_dir(case_id)
    path = cdir / "pages" / f"{stem}_p{page}.png"
    if not path.exists():
        # Fallback to first page if multi-page uploaded doc didn't match stem
        fallback = cdir / "pages" / f"evaluated_booklet_p{page}.png"
        if fallback.exists():
            path = fallback
        else:
            raise HTTPException(status_code=404, detail=f"Rendered page not found: {stem} p{page}")
    return FileResponse(path, media_type="image/png")


@app.post("/api/cases/{case_id}/resolve")
def resolve_flag(case_id: str, req: ResolutionRequest) -> Dict[str, Any]:
    case = _load_case(case_id)
    report = reconcile_case(case)
    if not any(f.flag_id == req.flag_id for f in report.flags):
        raise HTTPException(status_code=404, detail=f"Flag '{req.flag_id}' not found in {case_id}.")

    data = _load_resolutions()
    data.setdefault(case_id, {})[req.flag_id] = {
        "resolution": req.resolution.value,
        "reviewer_note": req.reviewer_note,
        "resolved_at": datetime.now(timezone.utc).isoformat(),
    }
    _save_resolutions(data)
    updated = _apply_resolutions(report)
    return {
        "ok": True,
        "note": "Demo review state saved. Institutional academic records are never modified.",
        "report": updated.model_dump(mode="json"),
    }


@app.get("/api/cases/{case_id}/export/{fmt}")
def export_case_report(case_id: str, fmt: Literal["json", "csv", "md", "pdf"]) -> Response:
    case = _load_case(case_id)
    report = _apply_resolutions(reconcile_case(case))
    if fmt == "json":
        return Response(
            content=report.model_dump_json(indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{case_id}_audit.json"'},
        )
    if fmt == "csv":
        return Response(
            content=render_csv_ledger(report),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{case_id}_ledger.csv"'},
        )
    if fmt == "md":
        return Response(
            content=render_markdown_report(report),
            media_type="text/markdown",
            headers={"Content-Disposition": f'attachment; filename="{case_id}_audit.md"'},
        )
    pdf_bytes = render_case_pdf_bytes(report)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{case_id}_audit.pdf"'},
    )


@app.post("/api/audit/custom")
def audit_custom_case(req: CustomAuditRequest) -> Dict[str, Any]:
    """Run live GradeGuard reconciliation on user-edited or custom CaseInput JSON."""
    report = reconcile_case(req.case)
    baseline = run_baseline(req.case)
    return {
        "report": report.model_dump(mode="json"),
        "baseline": baseline,
    }


@app.post("/api/audit/upload")
async def audit_uploaded_pdfs(files: List[UploadFile] = File(...)) -> Dict[str, Any]:
    """Accept real PDF uploads, extract text/metadata with pypdf, persist as live case, and audit."""
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one PDF file.")
    payload: List[tuple[str, bytes]] = []
    for f in files[:6]:
        name = Path(f.filename or "upload.pdf").name
        if not name.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail=f"Only PDF files are accepted (got '{name}').")
        raw = await f.read()
        if len(raw) > 20 * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"File '{name}' exceeds 20 MB limit.")
        payload.append((name, raw))

    result = analyze_uploaded_pdfs(payload)
    live_id = _next_live_case_id("LIVE")
    case = CaseInput.model_validate(result["case"])
    case.case_id = live_id
    case.title = f"Uploaded PDF Audit ({', '.join(n for n, _ in payload[:2])})"
    _persist_live_case(case, uploaded_pdfs=payload)
    report = reconcile_case(case)
    result["case_id"] = live_id
    result["report"] = report.model_dump(mode="json")
    return result


@app.post("/api/audit/patram-json")
async def audit_patram_json(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Import a real BharatGen Playground 'All results' JSON export, persist as case, and reconcile."""
    name = Path(file.filename or "patram_results.json").name
    if not name.lower().endswith(".json"):
        raise HTTPException(status_code=400, detail="Please upload a .json file exported from BharatGen Playground.")
    raw = await file.read()
    try:
        live_id = _next_live_case_id("PATRAM")
        case = parse_patram_bytes(raw, case_id=live_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid BharatGen Playground results JSON: {exc}") from exc

    _persist_live_case(case)
    report = reconcile_case(case)
    return {
        "case_id": live_id,
        "report": report.model_dump(mode="json"),
    }


@app.delete("/api/live-cases/{case_id}")
def delete_live_case(case_id: str) -> Dict[str, Any]:
    import shutil

    safe_id = Path(case_id).name
    target = LIVE_CASES_DIR / safe_id
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Live case '{safe_id}' not found.")
    shutil.rmtree(target)
    return {"ok": True, "deleted": safe_id}


@app.get("/api/benchmark")
def get_benchmark() -> Dict[str, Any]:
    summary_path = EVAL_DIR / "evaluation-summary.json"
    if summary_path.exists():
        return json.loads(summary_path.read_text(encoding="utf-8"))
    return run_benchmark(persist=True)


@app.get("/api/patram-live")
def get_patram_live() -> Dict[str, Any]:
    """Serve the 15 real live BharatGen Playground Patram 1.5 run results."""
    import csv

    csv_path = EVAL_DIR / "patram-live-results.csv"
    if not csv_path.exists():
        return {"workflow_id": "7i6cb23", "runs": [], "passed": 0, "total": 0}
    with csv_path.open("r", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    passed = sum(1 for r in rows if r.get("pass", "").lower() == "true")
    return {
        "workflow_id": "7i6cb23",
        "model": "Patram 1.5",
        "credits_remaining": 685,
        "credits_per_run": 20,
        "total": len(rows),
        "passed": passed,
        "pass_rate": round(passed / len(rows), 4) if rows else 0,
        "runs": rows,
    }


@app.get("/api/workflow/export")
def export_workflow() -> JSONResponse:
    wf_path = WORKFLOW_DIR / "gradeguard_workflow.json"
    if not wf_path.exists():
        raise HTTPException(status_code=404, detail="Workflow artifact missing.")
    data = json.loads(wf_path.read_text(encoding="utf-8"))
    return JSONResponse(
        content=data,
        headers={"Content-Disposition": 'attachment; filename="gradeguard_workflow.json"'},
    )


@app.get("/api/report/overview")
def get_overview_pdf() -> FileResponse:
    path = ROOT_DIR / "report" / "GradeGuard_Overview.pdf"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Overview PDF not generated yet.")
    return FileResponse(path, media_type="application/pdf", filename="GradeGuard_Overview.pdf")


# Serve built React production bundle from the same origin when ui/dist exists
UI_DIST_DIR = ROOT_DIR / "ui" / "dist"
if (UI_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(UI_DIST_DIR / "assets")), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> FileResponse:
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")
    candidate = (UI_DIST_DIR / full_path).resolve()
    if full_path and candidate.is_file() and str(candidate).startswith(str(UI_DIST_DIR.resolve())):
        return FileResponse(candidate)
    index_file = UI_DIST_DIR / "index.html"
    if index_file.exists():
        return FileResponse(
            index_file,
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
            },
        )
    raise HTTPException(status_code=404, detail="UI build not found. Run 'npm run build' in ui/.")
