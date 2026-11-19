"""Fixture text for the mock profile. No model, fully deterministic.

An image gets text only if:
1. it is a PNG with a `jp-ocr-text` text chunk (tests write these), or
2. its SHA-256 matches a sample image (data/samples) or an eval image
   (data/eval/images, truth in data/eval/truth/<name>.json).
Anything else returns None ("no OCR available"), never invented text.
"""
from __future__ import annotations

import hashlib
import json
from functools import lru_cache
from pathlib import Path

from PIL import Image

from ..config import settings

PNG_KEY = "jp-ocr-text"
AUDIO_PREFIX = b"JPMOCK-TRANSCRIPT:"  # mock STT: a test "audio" file that carries its transcript


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


@lru_cache(maxsize=1)
def _known() -> dict[str, str]:
    out: dict[str, str] = {}
    samples = settings.data_dir / "samples"
    manifest = samples / "manifest.json"
    if manifest.exists():
        for sid, meta in json.loads(manifest.read_text(encoding="utf-8")).items():
            img, txt = samples / "images" / meta.get("image", ""), samples / f"{sid}.txt"
            if img.is_file() and txt.is_file():
                out[_sha(img)] = txt.read_text(encoding="utf-8")
    ev = settings.data_dir / "eval"
    for img in sorted((ev / "images").glob("*")) if (ev / "images").is_dir() else []:
        truth = ev / "truth" / f"{img.stem}.json"
        if truth.is_file():
            t = json.loads(truth.read_text(encoding="utf-8"))
            if isinstance(t.get("text"), str):
                out[_sha(img)] = t["text"]
    return out


def text_for_image(path: Path) -> str | None:
    try:
        with Image.open(path) as im:
            chunk = getattr(im, "text", {}) or im.info
            if isinstance(chunk.get(PNG_KEY), str):
                return chunk[PNG_KEY]
    except Exception:  # noqa: BLE001
        return None
    return _known().get(_sha(path))


def transcript_for_audio(path: Path) -> str | None:
    data = path.read_bytes()[:4000]
    if data.startswith(AUDIO_PREFIX):
        return data[len(AUDIO_PREFIX):].decode("utf-8", "replace").strip()
    return None
