"""Spoken verdict: fixed sentences only, joined from cached clips.

What is spoken is built from the evidence record with fixed templates (the
verdict label + summary as shown on screen, each signal's title, each
missing item's title and action, a closing line). No model writes any of
it, and no value from the offer is spoken (names and numbers stay on the
screen), so every sentence can be cached ahead of time.

Audio is all-or-nothing: if any clip is missing, no audio is served, so a
warning can never be silently left out.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from ..config import settings
from ..ml import registry
from . import messages as M
from .coach import SPOKEN_NUMBER

VERDICT = {
    "verified": {"bn": "তথ্য মিলেছে। আমরা যা যা যাচাই করেছি, সব মিলেছে।",
                 "en": "Verified. Everything we checked matched."},
    "could_not_verify": {"bn": "যাচাই করা যায়নি। কিছু তথ্য পড়া বা মেলানো যায়নি।",
                         "en": "Could not verify. Some details couldn't be read or matched."},
    "high_risk": {"bn": "উচ্চ ঝুঁকির লক্ষণ। এই অফারে ঝুঁকির লক্ষণ পাওয়া গেছে। টাকা দেওয়ার আগে ভেবে দেখুন।",
                  "en": "High-risk signals. We found warning signs in this offer. Think carefully before you pay any money."},
}
CLOSING = {"bn": "বিস্তারিত তথ্য স্ক্রিনে দেখুন।", "en": "See the details on the screen."}
MISSING_CLIP = {"bn": "এই ফলাফলের অডিও এখনো তৈরি হয়নি। দয়া করে স্ক্রিনের লেখা পড়ুন।",
                "en": "Audio for this result isn't ready on this server yet. Please read the text on the screen."}
GAP_S = 0.35


def _end(text: str, lang: str) -> str:
    text = text.strip()
    return text if text[-1:] in "।.!?" else text + ("।" if lang == "bn" else ".")


def _pick(d: Any, lang: str) -> str | None:
    return d.get(lang) if isinstance(d, dict) else (d if isinstance(d, str) else None)


def sentences(record: dict[str, Any], lang: str) -> list[str]:
    state = record.get("verdict", {}).get("state", "could_not_verify")
    out = [VERDICT.get(state, VERDICT["could_not_verify"])[lang]]
    for s in record.get("signals", []):
        t = _pick(s.get("title"), lang)
        if t:
            out.append(_end(t, lang))
    for m in record.get("missing", []):
        for part in (m.get("title"), m.get("action")):
            t = _pick(part, lang)
            if t:
                out.append(_end(t, lang))
    out.append(CLOSING[lang])
    seen: set[str] = set()
    return [s for s in out if not (s in seen or seen.add(s))]


def all_fixed_sentences(rule_rows: dict[str, list], countries: dict, coach: list[dict], langs=("bn",)) -> list[tuple[str, str]]:
    """Every sentence `sentences()` can produce, plus the coach questions (for the cache builder)."""
    out: list[tuple[str, str]] = []
    for lang in langs:
        out += [(v[lang], lang) for v in VERDICT.values()] + [(CLOSING[lang], lang), (MISSING_CLIP[lang], lang)]
        out += [(n, lang) for n in SPOKEN_NUMBER[lang]]
        for title, action in M.MISSING.values():
            out += [(_end(title[lang], lang), lang), (_end(action[lang], lang), lang)]
        for c in countries.values():
            for code in ("ceiling_missing", "ceiling_unverified"):
                m = M.missing(code, country=c.name)
                out += [(_end(m["title"][lang], lang), lang), (_end(m["action"][lang], lang), lang)]
        for fn, args in ((M.sig_licence_not_active, ("RL-0", "suspended")), (M.sig_licence_not_found, ("RL-0",)),
                         (M.sig_licence_name_mismatch, ("RL-0", {"bn": "", "en": ""}, "")),
                         (M.sig_cost_above, (2.0, 1.0, {"bn": "", "en": ""})), (M.sig_wording, ([], []))):
            out.append((_end(fn(*args)["title"][lang], lang), lang))
        for row in rule_rows.get("route_rules", []):
            t = _pick(row.data.get("title"), lang)
            if t:
                out.append((_end(t, lang), lang))
        for trade in coach:
            for q in trade.get("questions", []):
                out.append((_end(q["prompt"][lang], lang), lang))
                out += [(_end(o[lang], lang), lang) for o in q.get("options", [])]
                if q.get("explain"):
                    out.append((_end(q["explain"][lang], lang), lang))
    seen: set[tuple[str, str]] = set()
    return [s for s in out if not (s in seen or seen.add(s))]


def compose(paths: list[Path], out: Path) -> Path:
    """Join clips with short pauses into one MP3 (WAV if MP3 encoding is unavailable)."""
    import numpy as np
    import soundfile as sf

    parts, rate = [], None
    for p in paths:
        data, sr = sf.read(str(p), dtype="float32", always_2d=False)
        if data.ndim > 1:
            data = data.mean(axis=1)
        if rate is None:
            rate = sr
        elif sr != rate:  # simple linear resample (clips from one voice share a rate; this is a fallback)
            n = int(len(data) * rate / sr)
            data = np.interp(np.linspace(0, len(data) - 1, n), np.arange(len(data)), data).astype("float32")
        parts += [data, np.zeros(int(rate * GAP_S), dtype="float32")]
    audio = np.concatenate(parts[:-1]) if parts else np.zeros(1, dtype="float32")
    peak = float(np.abs(audio).max() or 1.0)
    audio = audio / peak * 0.9 if peak > 1.0 else audio
    try:
        target = out.with_suffix(".mp3")
        sf.write(str(target), audio, rate or 16000, format="MP3")
        return target
    except Exception:  # noqa: BLE001 - libsndfile without MP3: fall back to WAV
        target = out.with_suffix(".wav")
        sf.write(str(target), audio, rate or 16000, subtype="PCM_16")
        return target


def check_audio(check_id: str, record: dict[str, Any], lang: str) -> dict[str, Any]:
    """-> {"path": Path} or {"missing": [sentences], "message": {...}}."""
    lines = sentences(record, lang)
    tts = registry.tts()
    digest = hashlib.sha256(json.dumps([tts.model_id, settings.tts_voice, lang, lines]).encode()).hexdigest()[:12]
    d = settings.audio_dir / "checks"
    d.mkdir(parents=True, exist_ok=True)
    for ext in (".mp3", ".wav"):
        hit = d / f"{check_id}-{lang}-{digest}{ext}"
        if hit.exists():
            return {"path": hit, "sentences": lines, "cached": True}
    clips = tts.clips([(s, lang) for s in lines])
    missing = [c.text for c in clips if c.path is None]
    if missing:
        return {"missing": missing, "message": MISSING_CLIP, "tts": tts.name}
    return {"path": compose([c.path for c in clips], d / f"{check_id}-{lang}-{digest}"), "sentences": lines,  # type: ignore[misc]
            "cached": False}


def delete_check_audio(check_id: str) -> None:
    for p in (settings.audio_dir / "checks").glob(f"{check_id}-*"):
        p.unlink(missing_ok=True)


def question_sentences(q: dict[str, Any], lang: str) -> list[str]:
    out = [_end(q["prompt"][lang], lang)]
    for i, o in enumerate(q.get("options", [])):
        out += [SPOKEN_NUMBER[lang][i], _end(o[lang], lang)]
    return out


def sentences_audio(lines: list[str], lang: str, name: str) -> dict[str, Any]:
    """Join fixed sentences into one file (cached by content). Same all-or-nothing rule."""
    tts = registry.tts()
    digest = hashlib.sha256(json.dumps([tts.model_id, settings.tts_voice, lang, lines]).encode()).hexdigest()[:16]
    d = settings.audio_dir / "joined"
    d.mkdir(parents=True, exist_ok=True)
    for ext in (".mp3", ".wav"):
        hit = d / f"{name}-{digest}{ext}"
        if hit.exists():
            return {"path": hit, "cached": True}
    clips = tts.clips([(s, lang) for s in lines])
    missing = [c.text for c in clips if c.path is None]
    if missing:
        return {"missing": missing, "message": MISSING_CLIP, "tts": tts.name}
    return {"path": compose([c.path for c in clips], d / f"{name}-{digest}"), "cached": False}  # type: ignore[misc]
