"""Tesseract 5 (ben+eng) document OCR, plus the PDF text layer and blur score.

- Images: Tesseract with Bangla + English ("ben+eng") when installed. The
  Docker image installs it; on a machine without it, the step reports
  "ocr_unavailable" and the check returns "Could not verify" (never a guess).
- PDFs: the embedded text layer (pypdf). Scanned PDFs without text are
  reported as "pdf_no_text".
- A blur score is measured first, so a blurry photo gets a specific message.
"""
from __future__ import annotations

import shutil
import subprocess
import time
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps, ImageStat

from ..config import settings

BLUR_THRESHOLD = 250.0  # edge variance below this = too blurry. Tuned on 4 sample images only (sharp 1750-2600, blurry 75): re-tune on real phone photos.


@dataclass
class OcrResult:
    text: str
    mean_confidence: float  # 0..1
    engine: str
    engine_version: str
    latency_ms: int
    outcome: str  # ok | unavailable | empty | blurry | no_text | error
    blur_score: float | None = None
    languages: list[str] = field(default_factory=list)


@lru_cache(maxsize=1)
def tesseract_info() -> tuple[str | None, str, list[str]]:
    cmd = settings.tesseract_cmd or shutil.which("tesseract")
    if not cmd:
        return None, "", []
    try:
        ver = subprocess.run([cmd, "--version"], capture_output=True, text=True, timeout=10)
        version = (ver.stdout or ver.stderr).splitlines()[0].strip()
        langs = subprocess.run([cmd, "--list-langs"], capture_output=True, text=True, timeout=10)
        available = [l.strip() for l in (langs.stdout or "").splitlines()[1:] if l.strip()]
        return cmd, version, available
    except (OSError, subprocess.SubprocessError):
        return None, "", []


def blur_score(img: Image.Image) -> float:
    g = ImageOps.grayscale(img)
    g.thumbnail((900, 900))
    edges = g.filter(ImageFilter.FIND_EDGES)
    return float(ImageStat.Stat(edges).var[0])


def ocr_image(path: Path) -> OcrResult:
    started = time.perf_counter()
    elapsed = lambda: int((time.perf_counter() - started) * 1000)  # noqa: E731
    try:
        img = Image.open(path)
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:  # noqa: BLE001 - any decode failure is "unreadable"
        return OcrResult("", 0.0, "pillow", "", elapsed(), "error")

    score = blur_score(img)
    cmd, version, langs = tesseract_info()
    if score < BLUR_THRESHOLD:
        return OcrResult("", 0.0, "tesseract" if cmd else "none", version, elapsed(), "blurry", score)
    if not cmd:
        return OcrResult("", 0.0, "none", "", elapsed(), "unavailable", score)

    import pytesseract  # imported lazily: only needed when Tesseract exists

    pytesseract.pytesseract.tesseract_cmd = cmd
    use = [l for l in ("ben", "eng") if l in langs] or ["eng"]
    gray = ImageOps.autocontrast(ImageOps.grayscale(img))
    # A low-height horizontal crop contains a line rather than a full page.
    # Explicit line segmentation keeps Tesseract from discarding isolated words.
    single_line = gray.height <= 64 and gray.width >= 4 * gray.height
    target_width = min(1400, 3 * gray.width) if single_line else 1400
    if max(gray.size) < target_width:
        factor = target_width / max(gray.size)
        gray = gray.resize((int(gray.width * factor), int(gray.height * factor)))
    try:
        data = pytesseract.image_to_data(gray, lang="+".join(use), config="--psm 7" if single_line else "",
                                         output_type=pytesseract.Output.DICT, timeout=60)
    except Exception:  # noqa: BLE001
        return OcrResult("", 0.0, "tesseract", version, elapsed(), "error", score, use)

    lines: dict[tuple[int, int, int], list[str]] = {}
    confs = []
    for i, word in enumerate(data["text"]):
        word = (word or "").strip()
        conf = float(data["conf"][i])
        if not word or conf < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append(word)
        confs.append(conf)
    text = "\n".join(" ".join(ws) for _, ws in sorted(lines.items()))
    mean = (sum(confs) / len(confs) / 100) if confs else 0.0
    outcome = "ok" if text.strip() else "empty"
    return OcrResult(text, mean, "tesseract", version, elapsed(), outcome, score, use)


def read_pdf(path: Path) -> OcrResult:
    started = time.perf_counter()
    try:
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        text = "\n".join((page.extract_text() or "") for page in reader.pages[:5])
        import pypdf

        version = pypdf.__version__
    except Exception:  # noqa: BLE001
        return OcrResult("", 0.0, "pypdf", "", int((time.perf_counter() - started) * 1000), "error")
    ms = int((time.perf_counter() - started) * 1000)
    if len(text.strip()) < 20:
        return OcrResult("", 0.0, "pypdf", version, ms, "no_text")
    return OcrResult(text, 1.0, "pypdf", version, ms, "ok")
