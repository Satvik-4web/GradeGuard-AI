"""Generate studio-clear per-scene voiceover MP3s using edge-tts + measure exact durations."""

from __future__ import annotations

import asyncio
import json
import subprocess
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "demo-video" / "public" / "audio"
OUT_DIR.mkdir(parents=True, exist_ok=True)

VOICE = "en-IN-PrabhatNeural"

SEGMENTS = [
    (
        "hook",
        "One missed answer, a misadded total, or a cover-sheet typo can change a student's result. "
        "Normal OCR just reads raw numbers, and chatbots try to grade answers. "
        "GradeGuard AI does something smarter: it audits already-evaluated exam paperwork with proof.",
    ),
    (
        "reveal",
        "Meet GradeGuard AI — built for BharatGen Patram Innovision Track 1. "
        "Patram 1.5 reads messy scanned answer booklets, cover sheets, and marks registers, "
        "then hands every extracted mark to our deterministic audit desk. Zero guesswork, zero silent edits.",
    ),
    (
        "playground",
        "First, inside the real BharatGen Playground, our no-code Patram 1.5 workflow splits booklets cleanly, "
        "extracts every mark including half-marks, runs free deterministic checks, and routes conflicts to Examiner Review.",
    ),
    (
        "mismatch",
        "Look at case GG02 in our live Audit Desk. Eight plus seven plus six point five plus nine plus four point five equals thirty-five. "
        "Yet the cover sheet and register both record thirty-three. "
        "Click any question bar, and GradeGuard highlights the exact source page side-by-side with the cover sheet.",
    ),
    (
        "abstention",
        "Now look at what sets GradeGuard apart: honest abstention. "
        "In GG15, question three is visibly blurred. Instead of guessing a score, Patram flags it illegible, "
        "GradeGuard pauses the final total at twenty-eight point five, and routes the booklet for human review.",
    ),
    (
        "defense",
        "It handles real-world traps too: subpart deduplication without double-counting, optional group rules, "
        "candidate ID mismatches, and even adversarial prompt-injection notes hidden inside the booklet.",
    ),
    (
        "benchmarks",
        "We tested all twenty-four synthetic cases against a frozen manifest. "
        "In live BharatGen Playground runs, Patram 1.5 scored thirteen out of fifteen, with two honest findings documented openly. "
        "Our deterministic engine passes twenty-four out of twenty-four with zero false-clears — compared to just seven out of twenty-four for a naive baseline.",
    ),
    (
        "trylive",
        "And it is a real product you can run right now: drag and drop your own exam PDFs, "
        "import Patram Playground results, or download printable PDF, CSV, and JSON audit reports in one click.",
    ),
    (
        "close",
        "GradeGuard AI. Every answer accounted for. Every mark traceable. Human examiners always stay in control.",
    ),
]


def _ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


async def _synth_all() -> None:
    manifest = {}
    for idx, (sid, text) in enumerate(SEGMENTS, start=1):
        out_mp3 = OUT_DIR / f"vo-{sid}.mp3"
        comm = edge_tts.Communicate(text, VOICE, rate="+6%")
        await comm.save(str(out_mp3))
        dur = _ffprobe_duration(out_mp3)
        manifest[sid] = {
            "index": idx,
            "file": f"audio/vo-{sid}.mp3",
            "audioDurationSec": round(dur, 3),
            "sceneDurationSec": round(dur + 0.9, 2),
            "text": text,
        }
        print(f"{sid:12s} -> {dur:5.2f}s (scene {dur + 0.9:5.2f}s)")

    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    total = sum(v["sceneDurationSec"] for v in manifest.values())
    print(f"TOTAL VIDEO DURATION: {total:.2f}s ({total/60:.2f} min)")


if __name__ == "__main__":
    asyncio.run(_synth_all())
