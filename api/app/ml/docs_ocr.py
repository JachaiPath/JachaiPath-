"""Document OCR adapters.

gpu + cpu: Tesseract 5, Bangla + English. PDFs: the text layer first; a
scanned PDF (no text layer) has its first pages rendered with pypdfium2
and read by Tesseract.
mock: fixed text for known fixture images (see mockdata.py); unknown
images are "unavailable", exactly like a server without OCR.
"""
from __future__ import annotations

import time
from pathlib import Path

from PIL import Image, ImageOps

from ..config import settings
from . import mockdata
from .base import DocumentOCR, OcrResult
from .tesseract import BLUR_THRESHOLD, blur_score, ocr_image, read_pdf, tesseract_info

PDF_MAX_PAGES = 3
PDF_RENDER_SCALE = 2.0  # ~144 dpi for A4: enough for Tesseract, keeps memory low


class TesseractDocOCR(DocumentOCR):
    name = "tesseract"

    @property
    def model_id(self) -> str:  # type: ignore[override]
        cmd, version, langs = tesseract_info()
        return f"{version or 'tesseract'} ({'+'.join(l for l in ('ben', 'eng') if l in langs) or 'no langs'})"

    def available(self) -> tuple[bool, str]:
        cmd, _, langs = tesseract_info()
        if not cmd:
            return False, "tesseract not installed"
        if "ben" not in langs:
            return True, "Bangla language data (ben) missing: English only"
        return True, ""

    @property
    def loaded(self) -> bool:  # Tesseract is a process per call: "loaded" = installed
        return bool(tesseract_info()[0])

    def read_image(self, path: Path) -> OcrResult:
        return ocr_image(path)

    def read_pdf(self, path: Path) -> OcrResult:
        layer = read_pdf(path)
        if layer.outcome != "no_text":
            return layer
        # Scanned PDF: render pages and OCR them.
        started = time.perf_counter()
        try:
            import pypdfium2 as pdfium
        except ImportError:
            return layer
        if not tesseract_info()[0]:
            return OcrResult("", 0.0, "none", "", layer.latency_ms, "no_text")
        texts, confs, version = [], [], ""
        try:
            pdf = pdfium.PdfDocument(str(path))
            for i in range(min(len(pdf), PDF_MAX_PAGES)):
                img = pdf[i].render(scale=PDF_RENDER_SCALE).to_pil()
                tmp = settings.tmp_dir / f"{path.stem}-p{i}.png"
                img.save(tmp)
                try:
                    r = ocr_image(tmp)
                finally:
                    tmp.unlink(missing_ok=True)
                version = r.engine_version
                if r.outcome == "ok":
                    texts.append(r.text)
                    confs.append(r.mean_confidence)
            pdf.close()
        except Exception:  # noqa: BLE001 - a broken PDF is "unreadable", never a crash
            return OcrResult("", 0.0, "tesseract+pdfium", version, int((time.perf_counter() - started) * 1000), "error")
        ms = layer.latency_ms + int((time.perf_counter() - started) * 1000)
        if not texts:
            return OcrResult("", 0.0, "tesseract+pdfium", version, ms, "no_text")
        return OcrResult("\n".join(texts), sum(confs) / len(confs), "tesseract+pdfium", version, ms, "ok",
                         languages=["ben", "eng"])


class MockDocOCR(DocumentOCR):
    name = "mock"
    model_id = "mock-ocr (fixture text)"

    def read_image(self, path: Path) -> OcrResult:
        started = time.perf_counter()
        try:
            img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        except Exception:  # noqa: BLE001
            return OcrResult("", 0.0, "mock", "1", 0, "error")
        score = blur_score(img)
        ms = int((time.perf_counter() - started) * 1000)
        if score < BLUR_THRESHOLD:
            return OcrResult("", 0.0, "mock", "1", ms, "blurry", score)
        text = mockdata.text_for_image(path)
        if text is None:
            return OcrResult("", 0.0, "mock", "1", ms, "unavailable", score)
        return OcrResult(text, 0.95, "mock", "1", ms, "ok" if text.strip() else "empty", score, ["ben", "eng"])

    def read_pdf(self, path: Path) -> OcrResult:
        return read_pdf(path)  # the text layer needs no model
