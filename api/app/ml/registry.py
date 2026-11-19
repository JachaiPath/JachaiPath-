"""The only place that knows which implementation runs for each task.

    from app.ml import registry
    registry.doc_ocr().read_image(path)

Implementations are created lazily (first use) and cached. Resident
adapters (OCR, extraction, embeddings, classifier) stay loaded; STT and TTS
load for one call and unload (memory budget: docs/ARCHITECTURE.md).
"""
from __future__ import annotations

import logging
import threading
from typing import Any, Callable

from ..config import settings
from . import catalog
from .base import Adapter, DocumentOCR, Embedder, FieldExtractor, ImageOCR, WordingClassifier, SpeechToText, TextToSpeech

log = logging.getLogger("jachaipath.ml")


def _doc_ocr(p: str) -> DocumentOCR:
    from .docs_ocr import MockDocOCR, TesseractDocOCR

    return MockDocOCR() if p == "mock" else TesseractDocOCR()


def _image_ocr(p: str) -> ImageOCR:
    from .image_ocr import EasyOcrOCR, MockImageOCR, VisionLlmOCR

    return {"gpu": VisionLlmOCR, "cpu": EasyOcrOCR, "mock": MockImageOCR}[p]()


def _extractor(p: str) -> FieldExtractor:
    from .extractor import LlamaCppExtractor, MockExtractor

    return MockExtractor() if p == "mock" else LlamaCppExtractor()


def _stt(p: str) -> SpeechToText:
    from .stt import FasterWhisperSTT, MockSTT

    if p == "mock":
        return MockSTT()
    return FasterWhisperSTT("cuda", "float16") if p == "gpu" else FasterWhisperSTT("cpu", "int8")


def _tts(p: str) -> TextToSpeech:
    from .tts import CacheOnlyTTS, MockTTS, ParlerTTS

    return {"gpu": ParlerTTS, "cpu": CacheOnlyTTS, "mock": MockTTS}[p]()


def _embedder(p: str) -> Embedder:
    from .embed import HashingEmbedder, SentenceTransformerEmbedder

    if p == "gpu":
        return SentenceTransformerEmbedder(catalog.EMBED_GPU, "cuda")
    if p == "cpu":
        return SentenceTransformerEmbedder(catalog.EMBED_CPU, "cpu", prefix="query: ")
    return HashingEmbedder()


def _classifier(p: str) -> WordingClassifier:
    from .classifier import TfidfLogRegClassifier

    return TfidfLogRegClassifier()


FACTORIES: dict[str, Callable[[str], Adapter]] = {
    "doc_ocr": _doc_ocr, "image_ocr": _image_ocr, "extract": _extractor, "stt": _stt,
    "tts": _tts, "embed": _embedder, "classify": _classifier,
}
RESIDENT = ("doc_ocr", "image_ocr", "extract", "embed", "classify")
_cache: dict[tuple[str, str], Adapter] = {}
_lock = threading.Lock()


def get(task: str) -> Any:
    key = (task, settings.model_profile)
    with _lock:
        if key not in _cache:
            _cache[key] = FACTORIES[task](settings.model_profile)
        return _cache[key]


def doc_ocr() -> DocumentOCR: return get("doc_ocr")  # noqa: E704
def image_ocr() -> ImageOCR: return get("image_ocr")  # noqa: E704
def extractor() -> FieldExtractor: return get("extract")  # noqa: E704
def stt() -> SpeechToText: return get("stt")  # noqa: E704
def tts() -> TextToSpeech: return get("tts")  # noqa: E704
def embedder() -> Embedder: return get("embed")  # noqa: E704
def classifier() -> WordingClassifier: return get("classify")  # noqa: E704


def preload() -> None:
    """Load the resident models (worker start-up). A missing model is logged, never fatal."""
    for task in RESIDENT:
        a = get(task)
        ok, reason = a.available()
        if not ok:
            log.warning("model %s (%s/%s) not available: %s", task, a.name, settings.model_profile, reason)
            continue
        try:
            a.load()
            log.info("model %s ready: %s %s", task, a.name, a.model_id)
        except Exception as exc:  # noqa: BLE001
            log.error("model %s failed to load: %s", task, exc)


def health() -> dict[str, Any]:
    out = {}
    for task in FACTORIES:
        try:
            out[task] = get(task).info()
        except Exception as exc:  # noqa: BLE001 - /health must always answer
            out[task] = {"task": task, "available": False, "reason": f"{type(exc).__name__}: {exc}"[:200]}
    return {"profile": settings.model_profile, "tasks": out}


def reset() -> None:
    """Tests: forget cached adapters (e.g. after changing the profile)."""
    with _lock:
        _cache.clear()
