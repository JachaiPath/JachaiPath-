"""Template fingerprint (64-bit SimHash) so officers can see ads that reuse
the same wording with different numbers. Digits, amounts and masked phones
are removed first, so only the template is compared."""
from __future__ import annotations

import hashlib
import re

from .text import norm

_STRIP = re.compile(r"\[[^\]]*\]|\d[\d,.\-:/]*")
_WORD = re.compile(r"\w+", re.UNICODE)


def simhash(text: str) -> str | None:
    words = _WORD.findall(_STRIP.sub(" ", norm(text)))
    if len(words) < 8:
        return None
    shingles = [" ".join(words[i:i + 3]) for i in range(len(words) - 2)]
    acc = [0] * 64
    for sh in shingles:
        h = int.from_bytes(hashlib.blake2b(sh.encode(), digest_size=8).digest(), "big")
        for bit in range(64):
            acc[bit] += 1 if h >> bit & 1 else -1
    value = sum(1 << bit for bit in range(64) if acc[bit] > 0)
    return f"{value:016x}"


def distance(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")
