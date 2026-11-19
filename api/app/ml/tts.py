"""Text-to-speech adapters. Fixed sentences only, always through the cache.

gpu: ai4bharat/indic-parler-tts. parler-tts pins transformers==4.46.1,
     which conflicts with the embedding model, so it runs in its own
     virtualenv (TTS_PYTHON) as a subprocess: started for a batch of
     missing clips, then it exits and its GPU memory is freed.
cpu: cache only. A clip that is not in the cache is reported as
     "clip_missing" (the API then says so clearly); nothing is synthesised.
mock: writes a short tone per sentence (clearly not speech), for tests.

The cache is filled ahead of time by scripts/build_tts_cache.py.
"""
from __future__ import annotations

import json
import math
import struct
import subprocess
import sys
import time
import wave
from pathlib import Path

from ..config import settings
from . import catalog
from .base import Call, TextToSpeech
from .stt import GPU_LOCK

PARLER_ID = "ai4bharat/indic-parler-tts"
DEFAULT_VOICE = ("A female speaker delivers clear, calm and slightly slow speech with a close-sounding, "
                 "very high quality recording and no background noise.")
WORKER_SCRIPT = Path(__file__).with_name("parler_worker.py")
BATCH_TIMEOUT_S = 900


class ParlerTTS(TextToSpeech):
    name = "indic-parler-tts"
    model_id = PARLER_ID
    can_synthesize = True

    def _python(self) -> str:
        return settings.tts_python or "/opt/tts/bin/python"

    def available(self) -> tuple[bool, str]:
        if not Path(self._python()).exists():
            return False, f"TTS virtualenv not found ({self._python()}); cached clips only"
        missing = [f for f in catalog.PARLER.required if not (catalog.path(catalog.PARLER) / f).exists()]
        if missing:
            return False, "indic-parler-tts not downloaded (gated: set HF_TOKEN, run make models); cached clips only"
        return True, ""

    def synthesize(self, sentences: list[tuple[str, str]]) -> list[tuple[Path | None, Call]]:
        items = [{"text": t, "lang": l, "out": str(self.cache_dir() / self.cache_key(t, l))} for t, l in sentences]
        job = {"model": str(catalog.path(catalog.PARLER)), "description": settings.tts_voice or DEFAULT_VOICE,
               "device": "cuda", "items": items}
        started = time.perf_counter()
        results: dict[str, dict] = {}
        with GPU_LOCK:  # never next to the STT model
            self._loaded = True
            try:
                proc = subprocess.run([self._python(), str(WORKER_SCRIPT)], input=json.dumps(job), text=True,
                                      capture_output=True, timeout=BATCH_TIMEOUT_S)
                for line in proc.stdout.splitlines():
                    if line.startswith("{"):
                        r = json.loads(line)
                        results[r["out"]] = r
                err = proc.stderr[-300:] if proc.returncode else ""
            except (subprocess.TimeoutExpired, OSError) as exc:
                err = type(exc).__name__
            finally:
                self._loaded = False
        total = int((time.perf_counter() - started) * 1000)
        out: list[tuple[Path | None, Call]] = []
        for it in items:
            r = results.get(it["out"], {})
            path = Path(r["path"]) if r.get("ok") and r.get("path") else None
            out.append((path, Call(self.task, self.model_id, settings.model_profile,
                                   int(r.get("ms", total)), "ok" if path else "error", detail=r.get("error", err)[:200])))
        return out


class CacheOnlyTTS(TextToSpeech):
    name = "cache-only"
    model_id = PARLER_ID  # same cache keys as the gpu profile, so a cache built there is served here
    can_synthesize = False

    def available(self) -> tuple[bool, str]:
        n = len(list(self.cache_dir().glob("*.wav")))
        return (True, f"{n} cached clips") if n else (False, "no cached clips (build them on the gpu profile: make tts-cache)")


class MockTTS(TextToSpeech):
    name = "mock"
    model_id = "mock-tts"
    can_synthesize = True

    def synthesize(self, sentences: list[tuple[str, str]]) -> list[tuple[Path | None, Call]]:
        out = []
        for text, lang in sentences:
            path = self.cache_dir() / f"{self.cache_key(text, lang)}.wav"
            rate, secs = 16000, 0.4
            with wave.open(str(path), "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(rate)
                w.writeframes(b"".join(struct.pack("<h", int(3000 * math.sin(2 * math.pi * 440 * i / rate)))
                                       for i in range(int(rate * secs))))
            out.append((path, Call(self.task, self.model_id, settings.model_profile, 0, "ok")))
        return out


if __name__ == "__main__":  # pragma: no cover
    sys.exit("run app/ml/parler_worker.py with the TTS virtualenv instead")
