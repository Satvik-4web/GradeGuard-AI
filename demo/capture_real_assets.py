"""Capture real, high-DPI screenshots of the live GradeGuard AI app for the demo video."""

from __future__ import annotations

import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "demo-video" / "public" / "captures"
OUT.mkdir(parents=True, exist_ok=True)

PLAYGROUND_EVIDENCE = Path(
    r"C:\Users\satvi\.gemini\antigravity\brain\5b9ac5d7-7f74-4803-942b-44171519d703\browser_evidence\dcf91fcf-fa54-4ec2-a91d-085f27ce8879"
)


def main() -> None:
    # Copy real BharatGen Playground screenshots (workflow build & live run results)
    for src_name, dst_name in [
        ("final_step_30.png", "playground_studio.png"),
        ("final_step_121.png", "playground_gg02_run.png"),
        ("final_step_162.png", "playground_gg15_blur.png"),
        ("final_step_176.png", "playground_gg23_run.png"),
    ]:
        src = PLAYGROUND_EVIDENCE / src_name
        if src.exists():
            shutil.copy2(src, OUT / dst_name)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page = context.new_page()

        # 1. GG02 Verdict + Marks Chart
        page.goto("http://127.0.0.1:8000/", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "ui_gg02_hero.png"))

        # 2. GG02 Side-by-Side Cover Compare
        page.locator("select[aria-label='Compare side-by-side']").select_option("cover_sheet.pdf")
        page.wait_for_timeout(500)
        page.locator("section").nth(2).scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "ui_gg02_compare.png"))
        page.locator("select[aria-label='Compare side-by-side']").select_option("none")

        # 3. GG15 Blurry Mark Abstention
        page.evaluate("window.scrollTo(0, 0)")
        page.get_by_role("button", name="Blurry Mark").click()
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "ui_gg15_blur.png"))

        # 4. GG23 Fake Note Trap (Prompt Injection)
        page.get_by_role("button", name="Fake Note Trap").click()
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "ui_gg23_injection.png"))

        # 5. Benchmarks Tab (Live Patram 1.5 + 24/24 Engine)
        page.get_by_role("button", name="Benchmarks").click()
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "ui_benchmarks_patram.png"))
        page.evaluate("window.scrollTo(0, 720)")
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "ui_benchmarks_engine.png"))

        # 6. Try Live Tab (Upload real PDF: 02_arithmetic_mismatch.pdf)
        page.get_by_role("button", name="Try Live").click()
        page.wait_for_timeout(500)
        pdf_input = page.locator("input[type='file'][accept*='pdf']")
        pdf_input.set_input_files(str(ROOT / "dummy_upload_tests" / "02_arithmetic_mismatch.pdf"))
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / "ui_trylive_upload.png"))

        # Clean up created LIVE-xxx case via API
        cases = page.request.get("http://127.0.0.1:8000/api/cases").json()
        for c in cases:
            if c["case_id"].startswith("LIVE-"):
                page.request.delete(f"http://127.0.0.1:8000/api/live-cases/{c['case_id']}")

        browser.close()

    print("Captured assets:", sorted(p.name for p in OUT.iterdir()))


if __name__ == "__main__":
    main()
