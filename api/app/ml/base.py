"""Model-layer interfaces. One abstract class per task.

The rest of the app only talks to these interfaces, through `app.ml.registry`.
Which implementation sits behind each one is chosen by MODEL_PROFILE
(gpu | cpu | mock). Every implementation:

- imports its heavy libraries lazily, so the app starts in any profile even
  when a library or model file is missing (the adapter then reports itself
  as unavailable in /health and returns an "unavailable" outcome);
- returns a `Call` for every model call (task, model, profile, latency,
  outcome), which is logged here and stored in the model_calls table.

Text read by a model from an uploaded file is data. No interface takes an
instruction from it, and no interface returns a decision: decisions are made
by plain code in app/pipeline/tools.py and verdict.py.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from abc import ABC, abstractmethod
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Iterator

from ..config import settings
from .tesseract import OcrResult  # noqa: F401  (re-exported: the OCR result type)

log = logging.getLogger("jachaipath.ml")


@dataclass
class Call:
    """One model call, as logged and stored."""
    task: str
    model: str
    profile: str
    latency_ms: int = 0
    outcome: str = "ok"
    version: str = ""
    detail: str = ""

    def to_record(self) -> dict[str, Any]:
        return {"kind": self.task, "model": self.model, "version": self.version, "profile": self.profile,
                "latencyMs": self.latency_ms, "outcome": self.outcome}


def log_call(call: Call) -> Call:
    log.info("model_call %s", json.dumps(asdict(call), ensure_ascii=False))
    return call


@contextmanager
def timed(task: str, model: str, version: str = "") -> Iterator[Call]:
    """`with timed("stt", name) as call: ...; call.outcome = "ok"` -> logged on exit, also on error."""
    call = Call(task, model, settings.model_profile, version=version, outcome="error")
    started = time.perf_counter()
    try:
        yield call
    finally:
        call.latency_ms = int((time.perf_counter() - started) * 1000)
        log_call(call)


class Adapter(ABC):
    """Common shape: a task name, the model it runs, and its load state."""
    task: str = ""
    name: str = ""  # implementation name, e.g. "tesseract", "llama.cpp", "mock"
    model_id: str = ""  # the model (or engine) this implementation runs
    resident: bool = True  # False = loaded on demand and unloaded after use (STT, TTS)

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._loaded = False

    def available(self) -> tuple[bool, str]:
        """(usable?, reason if not). Must be cheap and must never raise."""
        return True, ""

    def load(self) -> None:
        self._loaded = True

    def unload(self) -> None:
        self._loaded = False

    @property
    def loaded(self) -> bool:
        return self._loaded

    def info(self) -> dict[str, Any]:
        ok, reason = self.available()
        return {"task": self.task, "implementation": self.name, "model": self.model_id,
                "profile": settings.model_profile, "available": ok, "reason": reason or None,
                "loaded": self.loaded, "resident": self.resident}


# ---------------------------------------------------------------- OCR
class DocumentOCR(Adapter):
    """Printed documents and PDFs (offer letters, permits)."""
    task = "doc_ocr"

    @abstractmethod
    def read_image(self, path: Path) -> OcrResult: ...

    @abstractmethod
    def read_pdf(self, path: Path) -> OcrResult: ...


class ImageOCR(Adapter):
    """Ad images, social posts, chat screenshots (stylised text, mixed layouts)."""
    task = "image_ocr"

    @abstractmethod
    def read(self, path: Path) -> OcrResult: ...


# ---------------------------------------------------------------- extraction
@dataclass
class LlmExtraction:
    """Fields a language model found. Every value has passed schema validation
    and the grounding check (it literally appears in the text)."""
    fields: dict[str, Any] = field(default_factory=dict)
    unknown: list[str] = field(default_factory=list)  # fields dropped after the retry
    attempts: int = 0
    call: Call | None = None


class FieldExtractor(Adapter):
    task = "extract"

    @abstractmethod
    def extract(self, redacted_text: str, country_codes: list[str], job_ids: list[str]) -> LlmExtraction:
        """`redacted_text` must already be redacted (privacy.redact)."""


# ---------------------------------------------------------------- speech
@dataclass
class Transcript:
    text: str
    language: str
    confidence: float  # 0..1 (mean token probability where the engine gives it)
    call: Call


class SpeechToText(Adapter):
    task = "stt"
    resident = False

    @abstractmethod
    def transcribe(self, audio: Path, language: str = "bn") -> Transcript: ...


@dataclass
class Clip:
    path: Path | None  # None = not available (cpu profile, clip not in the cache)
    text: str
    lang: str
    cached: bool
    call: Call


class TextToSpeech(Adapter):
    """Fixed sentences only. Clips are cached on disk by a hash of (voice, lang, text)."""
    task = "tts"
    resident = False
    can_synthesize = False  # cpu profile: cache only

    def cache_dir(self) -> Path:
        d = settings.audio_dir / "cache"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def cache_key(self, text: str, lang: str) -> str:
        import hashlib

        return hashlib.sha256(f"{self.model_id}|{settings.tts_voice}|{lang}|{text.strip()}".encode()).hexdigest()[:32]

    def cached(self, text: str, lang: str) -> Path | None:
        for ext in (".wav", ".mp3"):
            p = self.cache_dir() / f"{self.cache_key(text, lang)}{ext}"
            if p.exists() and p.stat().st_size > 44:
                return p
        return None

    def clips(self, sentences: list[tuple[str, str]]) -> list[Clip]:
        """[(text, lang)] -> one Clip each. Cache first; synthesize the rest if this profile can."""
        out: list[Clip] = []
        todo: list[tuple[int, str, str]] = []
        for i, (text, lang) in enumerate(sentences):
            hit = self.cached(text, lang)
            if hit:
                out.append(Clip(hit, text, lang, True, Call(self.task, self.model_id, settings.model_profile, 0, "cache_hit")))
            else:
                out.append(Clip(None, text, lang, False, Call(self.task, self.model_id, settings.model_profile, 0, "clip_missing")))
                todo.append((i, text, lang))
        if todo and self.can_synthesize and self.available()[0]:
            made = self.synthesize([(t, l) for _, t, l in todo])
            for (i, text, lang), (path, call) in zip(todo, made):
                out[i] = Clip(path, text, lang, False, call)
        for c in out:
            if c.call.outcome != "cache_hit":
                log_call(c.call)
        return out

    def synthesize(self, sentences: list[tuple[str, str]]) -> list[tuple[Path | None, Call]]:
        """Write each sentence to the cache. Default: this profile cannot."""
        return [(None, Call(self.task, self.model_id, settings.model_profile, 0, "clip_missing")) for _ in sentences]


# ---------------------------------------------------------------- embeddings / classifier
class Embedder(Adapter):
    task = "embed"
    dims: int = 0

    @abstractmethod
    def embed(self, texts: list[str]) -> tuple[list[list[float]], Call]:
        """L2-normalised vectors, one per text (symmetric similarity: no query/passage split)."""


@dataclass
class ClassifierScore:
    probability: float | None  # P(high-risk wording); None = no trained model
    usable: bool  # held-out precision cleared the floor (settings.classifier_min_precision)
    threshold: float | None
    metrics: dict[str, Any]
    call: Call


class WordingClassifier(Adapter):
    task = "classify"

    @abstractmethod
    def score(self, text: str) -> ClassifierScore: ...
