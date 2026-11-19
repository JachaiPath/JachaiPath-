"""OCR evaluation on printed Bangla pages: character error rate per engine.

    make eval-ocr          (worker image; OCR_EVAL_DIR mounted at /data/ocr)

Input: the "Dataset for Bangla Text Detection and Recognition" layout (Mendeley Data,
doi:10.17632/n57phs3k4t.1, CC BY 4.0): `Image Folder/<book>/<page>.jpg` with the typed text in
`Word Folder/<book>/<page>.docx`. Engines: Tesseract ben+eng (always), EasyOCR bn+en (if
installed), Qwen3.5-9B vision (if the llama.cpp server has a vision projector). Writes
docs/EVALUATION_OCR.md.
"""
from __future__ import annotations

import argparse
import os
import re
import statistics
import sys
import time
import unicodedata
import zipfile
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("JP_SECRET_KEY", "ocr-eval")

ROOT = Path(__file__).resolve().parents[2]


def docx_text(path: Path) -> str:
    xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf-8")
    paras = re.findall(r"<w:p[ >].*?</w:p>", xml, re.S)
    return "\n".join("".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p)) for p in paras)


def flat(s: str) -> str:
    return "".join(unicodedata.normalize("NFC", s).split())


def cer(pred: str, truth: str) -> tuple[int, int]:
    a, b = flat(pred), flat(truth)
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1], len(b)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, default=Path(os.environ.get("OCR_EVAL_DIR", "/data/ocr")))
    ap.add_argument("--limit", type=int, default=100)
    args = ap.parse_args()
    from app.ml.docs_ocr import TesseractDocOCR
    from app.ml.image_ocr import EasyOcrOCR, VisionLlmOCR

    pairs = []
    for img in sorted((args.dir / "Image Folder").rglob("*")):
        if img.suffix.lower() in (".jpg", ".jpeg", ".png"):
            doc = args.dir / "Word Folder" / img.parent.name / (img.stem + ".docx")
            if doc.exists():
                pairs.append((img, docx_text(doc)))
    pairs = pairs[: args.limit]
    engines = [("Tesseract 5 ben+eng", TesseractDocOCR(), "read_image")]
    for name, a in (("EasyOCR bn+en", EasyOcrOCR()), ("Qwen3.5-9B vision (llama.cpp)", VisionLlmOCR())):
        if a.available()[0]:
            engines.append((name, a, "read"))
    lines = ["# OCR evaluation (printed Bangla pages)", "",
             f"Generated {date.today().isoformat()} by `api/eval/ocr_eval.py`.", "",
             f"- **Data:** {len(pairs)} page images from the Dataset for Bangla Text Detection and Recognition "
             "(Mendeley Data, doi:10.17632/n57phs3k4t.1, CC BY 4.0): pages 1 and 5 of every book in it (novels, "
             "stories, school books), with the typed text from the paired Word file as the reference.",
             "- **Measure:** character error rate with all whitespace removed (layout is not scored). "
             "Clean book scans: easier than phone photos of posters, harder than our synthetic renders.", "",
             "| Engine | Pages | Character error rate | Median time per page |", "|---|---|---|---|"]
    for name, eng, method in engines:
        d = n = 0
        times = []
        for img, truth in pairs:
            t = time.perf_counter()
            r = getattr(eng, method)(img)
            times.append(time.perf_counter() - t)
            e, length = cer(r.text if r.outcome == "ok" else "", truth)
            d, n = d + e, n + length
        lines.append(f"| {name} | {len(pairs)} | **{100 * d / max(1, n):.1f}%** ({d} / {n}) | {statistics.median(times):.1f} s |")
        print(lines[-1], flush=True)
    lines += ["", "Vision and EasyOCR rows appear only when that engine is available in the profile that ran this.", ""]
    out = Path(os.environ.get("JP_EVAL_OUT", ROOT / "docs")) / "EVALUATION_OCR.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    print("wrote", out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
