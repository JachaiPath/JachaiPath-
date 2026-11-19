"""Bangla speech-to-text evaluation: word and character error rate on a folder of clips.

    make eval-stt                     (inside the worker image; STT_EVAL_DIR mounted at /data/stt)
    python eval/stt_eval.py --dir <folder> [--limit 200]

Input: a FLEURS-style folder: `test.tsv` (tab-separated: id, file name, raw transcription, ...)
and `audio/test/<file name>`. Writes docs/EVALUATION_STT.md. The model is the one the
profile uses (gpu: fp16 on CUDA, cpu: int8), loaded once for the whole run.
"""
from __future__ import annotations

import argparse
import csv
import os
import re
import statistics
import sys
import time
import unicodedata
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("JP_SECRET_KEY", "stt-eval")

from app.config import settings  # noqa: E402
from app.ml import catalog  # noqa: E402
from app.ml.stt import SAMPLE_RATE, load_audio  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
_PUNCT = re.compile(r"[।॥.,!?;:\"'“”‘’()\[\]{}\-–—/…]")


def normalise(text: str) -> str:
    text = unicodedata.normalize("NFC", text).lower()
    return " ".join(_PUNCT.sub(" ", text).split())


def edits(a: list, b: list) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, default=Path(os.environ.get("STT_EVAL_DIR", "/data/stt")))
    ap.add_argument("--limit", type=int, default=200)
    ap.add_argument("--source", default="Google FLEURS bn_in test split (CC BY 4.0)")
    ap.add_argument("--out", default="EVALUATION_STT.md")
    ap.add_argument("--model-dir", type=Path, default=None, help="CTranslate2 model folder (default: the app's)")
    ap.add_argument("--speakers", default="Read speech by Indian Bengali speakers: not Bangladeshi workers, not phone-quality, not answers to coach questions. "
                    "The model's authors list FLEURS among their test sets (not training sets) and report 15.60% WER on it; we did not check their claim beyond this run.")
    args = ap.parse_args()

    rows = list(csv.reader((args.dir / "test.tsv").open(encoding="utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE))
    rows = sorted(rows, key=lambda r: r[1])[: args.limit]  # fixed, reproducible subset
    from faster_whisper import WhisperModel

    device, compute = ("cuda", "float16") if settings.model_profile == "gpu" else ("cpu", "int8")
    t0 = time.perf_counter()
    model_dir = args.model_dir or catalog.path(catalog.stt_spec())
    model = WhisperModel(str(model_dir), device=device, compute_type=compute)
    load_s = time.perf_counter() - t0
    w_err = w_tot = c_err = c_tot = 0
    audio_s = proc_s = 0.0
    per_clip, worst = [], []
    regions: dict[str, list[int]] = {}
    for r in rows:
        path = Path(r[1]) if Path(r[1]).is_absolute() else args.dir / "audio" / "test" / r[1]
        if not path.exists():
            continue
        audio = load_audio(path)
        t = time.perf_counter()
        segs, _ = model.transcribe(audio, language="bn", task="transcribe", beam_size=5, vad_filter=True,
                                   condition_on_previous_text=False)
        hyp = " ".join(s.text.strip() for s in segs)
        dt = time.perf_counter() - t
        ref_n, hyp_n = normalise(r[2]), normalise(hyp)
        we = edits(ref_n.split(), hyp_n.split())
        ce = edits(list(ref_n.replace(" ", "")), list(hyp_n.replace(" ", "")))
        w_err, w_tot = w_err + we, w_tot + len(ref_n.split())
        if len(r) > 3 and r[3]:
            reg = regions.setdefault(r[3], [0, 0, 0])
            reg[0], reg[1], reg[2] = reg[0] + we, reg[1] + len(ref_n.split()), reg[2] + 1
        c_err, c_tot = c_err + ce, c_tot + len(ref_n.replace(" ", ""))
        audio_s, proc_s = audio_s + len(audio) / SAMPLE_RATE, proc_s + dt
        per_clip.append(dt)
        if len(per_clip) % 10 == 0:
            print(f"transcribed {len(per_clip)} of {len(rows)} clips", flush=True)
        worst.append((we / max(1, len(ref_n.split())), r[1], ref_n, hyp_n))
    n = len(per_clip)
    if not n:
        print("no clips found in", args.dir)
        return 2
    worst.sort(reverse=True)
    wer, cer = 100 * w_err / w_tot, 100 * c_err / c_tot
    lines = [
        "# Speech-to-text evaluation (Bangla)", "",
        f"Generated {date.today().isoformat()} by `api/eval/stt_eval.py`, profile `{settings.model_profile}` "
        f"({device}, {compute}).", "",
        f"- **Model:** `{model_dir.name}` (OmiKhan/bangla-asr-whisper-medium, CTranslate2 float16), run by faster-whisper "
        "(beam 5, voice-activity filter), the same settings the coach endpoint uses.",
        f"- **Data:** {n} clips ({audio_s / 60:.1f} minutes) from {args.source}: the first {n} files by file name. {args.speakers}",
        "- **Normalisation:** Unicode NFC, lower case, punctuation (incl. ।) removed, spaces collapsed. No spelling-variant merging.",
        "",
        "| Measure | Result |", "|---|---|",
        f"| Word error rate | **{wer:.1f}%** ({w_err} / {w_tot} words) |",
        f"| Character error rate | {cer:.1f}% ({c_err} / {c_tot} characters) |",
        f"| Model load time in this evaluation process | {load_s:.1f} s |",
        f"| Transcription time per clip, median | {statistics.median(per_clip):.2f} s |",
        f"| Real-time factor (processing / audio) | {proc_s / audio_s:.3f} |",
        *([] if not regions else ["", "| Region | Clips | Word error rate |", "|---|---|---|"]
          + [f"| {k} | {v[2]} | {100 * v[0] / max(1, v[1]):.1f}% |" for k, v in sorted(regions.items())]),
        "", "## Five worst clips", "", "| Clip | WER | Reference | Heard |", "|---|---|---|---|",
    ]
    for w, name, ref, hyp in worst[:5]:
        lines.append(f"| {name} | {100 * w:.0f}% | {ref[:90]} | {hyp[:90]} |")
    lines += ["", "Real use needs a test on recordings from workers (phones, noise, Bangladeshi accents): see Roadmap.md.", ""]
    out = Path(os.environ.get("JP_EVAL_OUT", ROOT / "docs")) / args.out
    out.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[9:16]))
    print("wrote", out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
