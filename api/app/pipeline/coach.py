"""Coach answer scoring. Plain code: a spoken answer is matched to an option
only when the match is clear; otherwise it is "not understood" and the
worker is asked to try again or tap an option (never a guess).
"""
from __future__ import annotations

import difflib
import re

from .text import norm

ORDINALS = {
    0: ["1", "এক", "১", "প্রথম", "প্রথমটা", "ক", "one", "first", "a"],
    1: ["2", "দুই", "২", "দ্বিতীয়", "দুইটা", "খ", "two", "second", "b"],
    2: ["3", "তিন", "৩", "তৃতীয়", "তিনটা", "গ", "three", "third", "c"],
    3: ["4", "চার", "৪", "চতুর্থ", "ঘ", "four", "fourth", "d"],
}
SPOKEN_NUMBER = {"bn": ["এক।", "দুই।", "তিন।", "চার।"], "en": ["One.", "Two.", "Three.", "Four."]}
MIN_SCORE = 0.45
MIN_MARGIN = 0.10


def _tokens(s: str) -> list[str]:
    return [t for t in re.split(r"[\s,.;:!?।\"'()]+", norm(s)) if t]


def similarity(said: str, option: str) -> float:
    a, b = norm(said), norm(option)
    if not a or not b:
        return 0.0
    ratio = difflib.SequenceMatcher(None, a, b).ratio()
    ta, tb = set(_tokens(said)), set(_tokens(option))
    overlap = len(ta & tb) / len(tb) if tb else 0.0
    return round(max(ratio, overlap), 3)


def match(transcript: str, options: list[str]) -> tuple[int | None, list[float], str]:
    """-> (option index or None, score per option, how it matched)."""
    toks = _tokens(transcript)
    if not toks:
        return None, [0.0] * len(options), "empty"
    if len(toks) <= 3:  # "দুই", "option two", "দ্বিতীয়টা"
        hits = {i for i, words in ORDINALS.items() if i < len(options) and any(w in toks for w in words)}
        if len(hits) == 1:
            return hits.pop(), [0.0] * len(options), "ordinal"
    scores = [similarity(transcript, o) for o in options]
    ranked = sorted(range(len(options)), key=lambda i: -scores[i])
    best = ranked[0]
    second = scores[ranked[1]] if len(ranked) > 1 else 0.0
    if scores[best] >= MIN_SCORE and scores[best] - second >= MIN_MARGIN:
        return best, scores, "text"
    return None, scores, "unclear"
