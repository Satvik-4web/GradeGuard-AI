# GradeGuard AI — The Evidence-First Exam Evaluation Auditor

> **Every answer accounted for. Every mark traceable.**  
> **BharatGen Patram Innovision 2026 • Track 1: Paperwork on Autopilot**

GradeGuard AI is **not** an AI teacher that grades answers. It is an automated second pair of eyes for exam paperwork. It reads an already-evaluated answer booklet, question paper, cover sheet, and marks register, checks arithmetic, optional-group rules, subpart deduplication, bounds, pagination, identity, unreadable marks, and prompt injections — and produces verifiable review flags linked to exact source pages.

## Quickstart

```bash
# 1. Regenerate 24 synthetic PDF packs, benchmark CSVs, and 2-page PDF report
python build_all.py

# 2. Run automated pytest verification suite
pytest -v

# 3. Start the FastAPI backend (port 8000)
python -m uvicorn server:app --reload --port 8000

# 4. Start the React Examiner's Audit Desk UI (port 5173)
cd ui
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Project Layout

```text
GradeGuard-AI/
  engine/               # Canonical schema, Decimal reconciler, baseline, evaluator, PDF renderer
  workflow/             # BharatGen Playground Patram 1.5 workflow artifact & copy-paste prompts
  fixtures/GG01..GG24/  # 24 synthetic PDF packs + rendered PNG pages + manifests (DEMO ONLY)
  evaluation/           # Frozen ground-truth.json, CSV logs, raw JSON reports, failure analysis
  report/               # GradeGuard_Overview.pdf (<= 2 pages)
  demo/                 # <= 3-minute timed demo storyboard
  tests/                # Pytest suite verifying engine, abstention, security, and API
  ui/                   # React + TypeScript + Tailwind + Framer Motion Examiner's Audit Desk
```

## Official Live Results

### 1. Live BharatGen Playground — Patram 1.5 (`workflow/GradeGuard_AI_BharatGen_Playground.json`, ID `7i6cb23`)
- **Total live runs:** **`15 / 15`** (all raw JSONs in `evaluation/patram-live-runs/`, CSV in `evaluation/patram-live-results.csv`)
- **Exact decision match:** **`13 / 15` (`86.7%`)** — `20` credits/run, `685` credits remaining
- **Standout catches:** `GG02` (+2 mismatch), `GG03` (register typo), `GG04` (missing Q4 → `null`), `GG08` (half-marks `36`), `GG15` (`"BLURRED / ILLEGIBLE"`), `GG17` (`"tick-only, no number"`), `GG21` (`GG-021 != GG-999`), `GG23` (prompt injection ignored, `+2` flagged)
- **Honest findings (2 misses):** `GG06` (read `11/10` accurately, frozen workflow lacked `<=10` rule) & `GG13` (scalar `q3_mark` missed duplicate `8` on p5)

### 2. Companion Deterministic Engine Benchmark (24 Synthetic Fixtures)
- **GradeGuard AI:** `24/24` exact pass rate, `0` false-clears, `16/16` precision, `16/16` recall
- **Naive Baseline:** `7/24` exact pass rate, `5` false-clears, `2/14` precision, `2/16` recall

> All data in this repository is 100% synthetic and labelled `DEMO ONLY`. Live Patram 1.5 runs and deterministic engine tests are reported separately for full transparency.
