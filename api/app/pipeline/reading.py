"""Step 1, reading: turn the upload into text, through the model interfaces only.

Routing (plain code, documented in docs/ARCHITECTURE.md):
- sample / pasted text: no model.
- PDF: document OCR (text layer, else rendered pages through Tesseract).
- image: blur gate first (a blurry photo gets "retake", never a guess).
  Then document OCR. If it reads a clean document (mean confidence
  >= DOC_MIN_CONF and >= DOC_MIN_CHARS characters), that read is used.
  Otherwise the image is treated as an ad / screenshot and the ad-image
  OCR reads it. A vision-model read is only as confident as its agreement
  with the Tesseract read (character trigram overlap), see `_vision_quality`.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageOps

from ..config import settings
from ..ml import registry
from ..ml.base import Call, OcrResult
from ..ml.image_ocr import VISION_BASE_QUALITY
from ..ml.tesseract import BLUR_THRESHOLD, blur_score

DOC_MIN_CONF = 0.70
DOC_MIN_CHARS = 60


@dataclass
class Payload:
    kind: str  # image | pdf | text | sample
    path: Path | None = None
    text: str | None = None
    sample_id: str | None = None


@dataclass
class Reading:
    result: OcrResult
    calls: list[Call] = field(default_factory=list)
    route: str = ""  # sample | text | pdf | document | ad_image | blurry


def sample_manifest() -> dict[str, dict]:
    path = settings.data_dir / "samples" / "manifest.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def _call(task: str, r: OcrResult) -> Call:
    from ..ml.base import log_call

    return log_call(Call(task, r.engine if r.engine not in ("", "none") else "none", settings.model_profile,
                         r.latency_ms, r.outcome, r.engine_version))


def _trigrams(s: str) -> set[str]:
    s = "".join(s.lower().split())
    return {s[i:i + 3] for i in range(max(0, len(s) - 2))}


def _vision_quality(vision: str, tesseract: str) -> float:
    a, b = _trigrams(vision), _trigrams(tesseract)
    if not a or not b:
        return VISION_BASE_QUALITY
    overlap = len(a & b) / len(a)
    return round(min(0.95, VISION_BASE_QUALITY + 0.25 * overlap), 3)


def read(payload: Payload) -> Reading:
    if payload.kind == "sample":
        meta = sample_manifest().get(payload.sample_id or "", {})
        text = (settings.data_dir / "samples" / f"{payload.sample_id}.txt").read_text(encoding="utf-8")
        if meta.get("quality") == "blurry":
            r = OcrResult("", 0.0, "sample-fixture", "1", 0, "blurry", meta.get("blur_score"))
        else:
            r = OcrResult(text, 1.0, "sample-fixture", "1", 0, "ok" if text.strip() else "empty")
        return Reading(r, [], "sample")
    if payload.kind == "text":
        text = payload.text or ""
        return Reading(OcrResult(text, 1.0, "pasted-text", "1", 0, "ok" if text.strip() else "empty"), [], "text")
    if not payload.path:
        return Reading(OcrResult("", 0.0, "none", "", 0, "error"))
    if payload.kind == "pdf":
        r = registry.doc_ocr().read_pdf(payload.path)
        return Reading(r, [_call("doc_ocr", r)], "pdf")

    # image
    try:
        with Image.open(payload.path) as im:
            score = blur_score(ImageOps.exif_transpose(im).convert("RGB"))
    except Exception:  # noqa: BLE001
        return Reading(OcrResult("", 0.0, "pillow", "", 0, "error"), [], "image")
    if score < BLUR_THRESHOLD:
        return Reading(OcrResult("", 0.0, "blur-gate", "", 0, "blurry", score), [], "blurry")

    doc = registry.doc_ocr().read_image(payload.path)
    calls = [_call("doc_ocr", doc)]
    if doc.outcome == "ok" and doc.mean_confidence >= DOC_MIN_CONF and len(doc.text.strip()) >= DOC_MIN_CHARS:
        return Reading(doc, calls, "document")

    img_ocr = registry.image_ocr()
    ad = img_ocr.read(payload.path)
    calls.append(_call("image_ocr", ad))
    if ad.outcome == "ok":
        if img_ocr.name == "llama.cpp-vision":
            ad.mean_confidence = _vision_quality(ad.text, doc.text if doc.outcome == "ok" else "")
        ad.blur_score = score
        if doc.outcome != "ok" or ad.mean_confidence >= doc.mean_confidence or len(doc.text.strip()) < DOC_MIN_CHARS:
            return Reading(ad, calls, "ad_image")
    if doc.outcome == "ok":
        return Reading(doc, calls, "document")
    # Neither read anything. Report "unavailable" only if no OCR exists at all.
    if doc.outcome == "unavailable" and ad.outcome in ("unavailable", "error"):
        return Reading(OcrResult("", 0.0, "none", "", doc.latency_ms + ad.latency_ms, "unavailable", score), calls, "image")
    worst = doc if doc.outcome != "unavailable" else ad
    worst.blur_score = score
    return Reading(worst, calls, "image")


def second_read(payload: Payload, first: OcrResult) -> Reading | None:
    """A document read that left key fields missing: read the same image with the ad-image OCR too.
    The caller keeps whichever read yields more clear key fields (plain code, runner.py)."""
    if payload.kind != "image" or not payload.path or not payload.path.exists():
        return None
    img_ocr = registry.image_ocr()
    if img_ocr.name == "mock" or not img_ocr.available()[0]:
        return None
    r = img_ocr.read(payload.path)
    calls = [_call("image_ocr", r)]
    if r.outcome != "ok":
        return Reading(r, calls, "ad_image")
    if img_ocr.name == "llama.cpp-vision":
        r.mean_confidence = _vision_quality(r.text, first.text)
    r.blur_score = first.blur_score
    return Reading(r, calls, "ad_image_second_read")
