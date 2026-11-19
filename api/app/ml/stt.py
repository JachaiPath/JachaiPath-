"""Speech-to-text adapters (Bangla).

gpu: OmiKhan/bangla-asr-whisper-medium, converted to CTranslate2, run by
     faster-whisper on CUDA in float16.
cpu: the same converted model on the CPU in int8 (CTranslate2 quantises
     the float16 weights when it loads them).
mock: a test "audio" file that carries its own transcript (mockdata.py).

Memory budget: the model is loaded for one request and unloaded right
after it (resident = False), so it never sits next to the TTS model.
"""
from __future__ import annotations

import gc
import threading
from pathlib import Path

from ..config import settings
from . import catalog, mockdata
from .base import Call, SpeechToText, Transcript, log_call, timed

GPU_LOCK = threading.Lock()  # STT and TTS never hold GPU memory at the same time


SAMPLE_RATE = 16000


def load_audio(path: Path):
    """Any common recording -> mono float32 at 16 kHz. soundfile first (wav, flac, ogg, mp3),
    PyAV for the rest (webm/opus from browsers, m4a). Done here because faster-whisper's own
    decoder breaks on newer PyAV versions."""
    import numpy as np

    try:
        import soundfile as sf

        data, rate = sf.read(str(path), dtype="float32", always_2d=True)
        data = data.mean(axis=1)
    except Exception:  # noqa: BLE001 - not a soundfile format: decode with PyAV
        import av

        frames = []
        with av.open(str(path)) as container:
            resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
            for frame in container.decode(audio=0):
                frames += [f.to_ndarray().reshape(-1) for f in resampler.resample(frame)]
            frames += [f.to_ndarray().reshape(-1) for f in resampler.resample(None)]
        data = (np.concatenate(frames).astype("float32") / 32768.0) if frames else np.zeros(0, "float32")
        rate = SAMPLE_RATE
    if rate != SAMPLE_RATE and len(data):
        n = int(len(data) * SAMPLE_RATE / rate)
        data = np.interp(np.linspace(0, len(data) - 1, n), np.arange(len(data)), data).astype("float32")
    return data


def free_gpu() -> None:
    gc.collect()
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:  # noqa: BLE001 - torch is optional here
        pass


class FasterWhisperSTT(SpeechToText):
    name = "faster-whisper"

    @property
    def model_id(self) -> str:
        spec = catalog.stt_spec()
        return f"{spec.key} (ct2)" if spec == catalog.WHISPER_DIALECT_CT2 else "OmiKhan/bangla-asr-whisper-medium (ct2)"

    def __init__(self, device: str, compute_type: str) -> None:
        super().__init__()
        self.device, self.compute_type = device, compute_type
        self._model = None

    def _dir(self) -> Path:
        return catalog.path(catalog.stt_spec())

    def available(self) -> tuple[bool, str]:
        import importlib.util

        if importlib.util.find_spec("faster_whisper") is None:
            return False, "faster-whisper not installed (worker image)"
        missing = [f for f in catalog.stt_spec().required if not (self._dir() / f).exists()]
        if missing:
            return False, f"converted model missing in {self._dir()} (run make models)"
        return True, ""

    def load(self) -> None:
        from faster_whisper import WhisperModel

        self._model = WhisperModel(str(self._dir()), device=self.device, compute_type=self.compute_type)
        self._loaded = True

    def unload(self) -> None:
        self._model = None
        self._loaded = False
        free_gpu()

    def transcribe(self, audio: Path, language: str = "bn") -> Transcript:
        with timed(self.task, f"{self.model_id} {self.device}/{self.compute_type}") as call:
            if not self.available()[0]:
                call.outcome = "unavailable"
                return Transcript("", language, 0.0, call)
            with GPU_LOCK if self.device == "cuda" else self._lock:
                try:
                    self.load()
                    segments, info = self._model.transcribe(load_audio(audio), language=language, task="transcribe",  # type: ignore[union-attr]
                                                            beam_size=5, vad_filter=True, condition_on_previous_text=False)
                    segs = list(segments)
                finally:
                    self.unload()
            text = " ".join(s.text.strip() for s in segs).strip()
            import math

            probs = [math.exp(s.avg_logprob) for s in segs if s.avg_logprob is not None]
            conf = sum(probs) / len(probs) if probs else 0.0
            call.outcome = "ok" if text else "empty"
            return Transcript(text, language, round(conf, 3), call)


class MockSTT(SpeechToText):
    name = "mock"
    model_id = "mock-stt (transcript carried by the test file)"

    def transcribe(self, audio: Path, language: str = "bn") -> Transcript:
        text = mockdata.transcript_for_audio(audio)
        call = log_call(Call(self.task, self.model_id, settings.model_profile, 0,
                             "unavailable" if text is None else ("ok" if text else "empty")))
        return Transcript(text or "", language, 0.95 if text else 0.0, call)
