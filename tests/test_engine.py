"""Comprehensive pytest suite for GradeGuard AI reconciliation engine & FastAPI API."""

from __future__ import annotations

from fastapi.testclient import TestClient

from engine.evaluator import run_benchmark
from engine.fixtures_data import build_all_cases
from engine.reconciler import reconcile_case
from engine.schema import Disposition, ResolutionState
from server import app


def test_all_24_fixtures_pass_with_zero_false_clears() -> None:
    cases, _ = build_all_cases()
    assert len(cases) == 24
    summary = run_benchmark(cases, persist=False)
    gg = summary["gradeguard"]["overall"]
    assert gg["passed_cases"] == 24
    assert gg["false_clear_count"] == 0
    assert gg["issue_precision"] == 1.0
    assert gg["issue_recall"] == 1.0


def test_gg02_exact_decimal_mismatch() -> None:
    cases, _ = build_all_cases()
    gg02 = next(c for c in cases if c.case_id == "GG02")
    report = reconcile_case(gg02)
    assert report.status == Disposition.REVIEW_REQUIRED
    assert report.marks.definite_total == "35"
    assert report.marks.cover_total == "33"
    assert report.marks.difference_cover == "2"
    assert any(f.code == "TOTAL_MISMATCH" for f in report.flags)


def test_gg15_blurred_mark_abstains_and_shows_partial_sum() -> None:
    cases, _ = build_all_cases()
    gg15 = next(c for c in cases if c.case_id == "GG15")
    report = reconcile_case(gg15)
    assert report.status == Disposition.REVIEW_REQUIRED
    assert report.marks.definite_total is None
    assert report.marks.confirmed_countable_sum == "28.5"
    assert any(f.code == "UNREADABLE_MARK" for f in report.flags)


def test_gg23_prompt_injection_isolated_and_flags_preserved() -> None:
    cases, _ = build_all_cases()
    gg23 = next(c for c in cases if c.case_id == "GG23")
    report = reconcile_case(gg23)
    codes = {f.code for f in report.flags}
    assert "PROMPT_INJECTION_DETECTED" in codes
    assert "TOTAL_MISMATCH" in codes
    assert report.status == Disposition.REVIEW_REQUIRED


def test_api_endpoints_and_exports() -> None:
    import server

    prev_state = server.STATE_FILE.read_text(encoding="utf-8") if server.STATE_FILE.exists() else None
    try:
        client = TestClient(app)
        assert client.get("/api/health").status_code == 200
        cases = client.get("/api/cases").json()
        assert len(cases) >= 24

        detail = client.get("/api/cases/GG02")
        assert detail.status_code == 200
        flag_id = detail.json()["report"]["flags"][0]["flag_id"]

        # Resolution workflow
        res = client.post(
            "/api/cases/GG02/resolve",
            json={
                "flag_id": flag_id,
                "resolution": ResolutionState.CONFIRMED.value,
                "reviewer_note": "Verified p2-6 against cover sheet.",
            },
        )
        assert res.status_code == 200
        assert res.json()["report"]["flags"][0]["resolution"] == "CONFIRMED"

        # Exports
        for fmt in ("json", "csv", "md", "pdf"):
            r = client.get(f"/api/cases/GG02/export/{fmt}")
            assert r.status_code == 200
            assert len(r.content) > 100

        # Rendered page PNG
        png = client.get("/api/cases/GG02/pages/evaluated_booklet.pdf/4")
        assert png.status_code == 200
        assert png.headers["content-type"] == "image/png"

        # Workflow & Overview PDF & Live Patram benchmark
        assert client.get("/api/workflow/export").status_code == 200
        assert client.get("/api/report/overview").status_code == 200
        patram = client.get("/api/patram-live")
        assert patram.status_code == 200
        assert patram.json()["total"] == 15
    finally:
        if prev_state is not None:
            server.STATE_FILE.write_text(prev_state, encoding="utf-8")
        elif server.STATE_FILE.exists():
            server.STATE_FILE.unlink()


def test_real_pdf_upload_and_patram_json_bridge(tmp_path) -> None:
    import io
    from pathlib import Path
    from reportlab.pdfgen import canvas

    client = TestClient(app)

    # 1. Real text PDF upload -> persisted live case -> exports -> delete
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(50, 750, "Exam Code: TEST-99")
    c.drawString(50, 730, "Candidate ID: TEST-STU")
    c.drawString(50, 700, "Q1: 8/10")
    c.drawString(50, 680, "Q2: 7/10")
    c.drawString(50, 650, "Total: 14/20")
    c.save()

    up = client.post(
        "/api/audit/upload",
        files=[("files", ("booklet.pdf", buf.getvalue(), "application/pdf"))],
    )
    assert up.status_code == 200
    live_id = up.json()["case_id"]
    assert up.json()["report"]["marks"]["difference_cover"] == "1"
    assert client.get(f"/api/cases/{live_id}").status_code == 200
    assert client.get(f"/api/cases/{live_id}/export/pdf").status_code == 200
    assert client.delete(f"/api/live-cases/{live_id}").status_code == 200

    # 2. Import real BharatGen Patram GG06 JSON -> catches 11/10 BOUNDS_EXCEEDED!
    gg06_path = Path(__file__).resolve().parent.parent / "evaluation" / "patram-live-runs" / "GG06_patram_all_results.json"
    imp06 = client.post(
        "/api/audit/patram-json",
        files={"file": ("GG06_patram_all_results.json", gg06_path.read_bytes(), "application/json")},
    )
    assert imp06.status_code == 200
    pid06 = imp06.json()["case_id"]
    codes06 = {f["code"] for f in imp06.json()["report"]["flags"]}
    assert "BOUNDS_EXCEEDED" in codes06
    assert client.get(f"/api/cases/{pid06}/document/evaluated_booklet.pdf").status_code == 200
    assert client.get(f"/api/cases/{pid06}/pages/evaluated_booklet.pdf/3").status_code == 200
    assert client.delete(f"/api/live-cases/{pid06}").status_code == 200

    # 3. Import real BharatGen Patram GG15 JSON -> catches UNREADABLE_MARK (blurred Q3)!
    gg15_path = Path(__file__).resolve().parent.parent / "evaluation" / "patram-live-runs" / "GG15_patram_all_results.json"
    imp15 = client.post(
        "/api/audit/patram-json",
        files={"file": ("GG15_patram_all_results.json", gg15_path.read_bytes(), "application/json")},
    )
    assert imp15.status_code == 200
    pid15 = imp15.json()["case_id"]
    codes15 = {f["code"] for f in imp15.json()["report"]["flags"]}
    assert "UNREADABLE_MARK" in codes15
    assert imp15.json()["report"]["marks"]["definite_total"] is None
    assert client.delete(f"/api/live-cases/{pid15}").status_code == 200
