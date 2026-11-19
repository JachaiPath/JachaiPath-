"""Near-duplicate offer text, for the scam-network view (staff only).

Two checks are linked as the same text template when any of these holds
(union-find over all pairs, thresholds in settings / .env):
- SimHash distance <= SIMHASH_MAX (fingerprint.py), or
- embedding cosine >= CLUSTER_EMBED_MIN, only between vectors from the same model, or
- character 5-gram Jaccard >= CLUSTER_NGRAM_MIN.
Only redacted text is compared. This links ads; it says nothing about who
wrote them, and no verdict depends on it.
"""
from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

from ..config import settings
from ..ml.embed import cosine
from .fingerprint import distance
from .text import norm

SIMHASH_MAX = 6
NGRAM = 5
_MASK = re.compile(r"\[[^\]]{0,40}\]")  # redaction masks differ per ad; drop them


@dataclass
class Item:
    id: str
    simhash: str | None = None
    embedding: list[float] | None = None
    model: str | None = None
    text: str = ""


def ngrams(text: str, n: int = NGRAM) -> set[str]:
    s = norm(_MASK.sub(" ", text)).replace(" ", "")
    return {s[i:i + n] for i in range(max(0, len(s) - n + 1))}


def jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def groups(items: list[Item]) -> tuple[dict[str, str], Counter]:
    """-> (check id -> group id, how many links each method made). Singletons are their own group."""
    parent = {it.id: it.id for it in items}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    grams = {it.id: ngrams(it.text) for it in items}
    links: Counter = Counter()
    for i, a in enumerate(items):
        for b in items[i + 1:]:
            how = None
            if a.simhash and b.simhash and distance(a.simhash, b.simhash) <= SIMHASH_MAX:
                how = "simhash"
            elif (a.embedding and b.embedding and a.model == b.model
                  and cosine(a.embedding, b.embedding) >= settings.cluster_embed_min):
                how = "embedding"
            else:
                ga, gb = grams[a.id], grams[b.id]
                if ga and gb and min(len(ga), len(gb)) / max(len(ga), len(gb)) >= settings.cluster_ngram_min \
                        and jaccard(ga, gb) >= settings.cluster_ngram_min:
                    how = "char_ngram"
            if how:
                links[how] += 1
                parent[find(a.id)] = find(b.id)
    return {it.id: find(it.id) for it in items}, links
