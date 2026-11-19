"""Redaction of ID, passport and phone numbers.

Runs on every piece of text before it is stored and before any hosted model
call. Phone numbers are replaced by a mask that keeps the last two digits,
and a keyed hash lets officers see that two ads share a number without the
number itself ever being stored.

Bangla digits are converted 1:1 to ASCII for matching, so character positions
line up and the original script is kept in the redacted text.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .security import keyed_hash

BN_DIGITS = "০১২৩৪৫৬৭৮৯"
_TO_ASCII = str.maketrans(BN_DIGITS, "0123456789")

# 10-15 digits with optional +, spaces or dashes; commas are excluded so money
# amounts like 4,50,000 are never mistaken for phone numbers.
_NUMBERISH = re.compile(r"(?<![\w])\+?\d[\d\s-]{8,18}\d(?![\w])")
_PASSPORT = re.compile(r"(?<![A-Za-z0-9])[A-Za-z]{1,2}\d{7}(?![A-Za-z0-9])")


def to_ascii_digits(text: str) -> str:
    return text.translate(_TO_ASCII)


@dataclass
class Redaction:
    text: str
    phone_hashes: list[str] = field(default_factory=list)
    phone_tails: list[str] = field(default_factory=list)
    id_numbers: int = 0
    passports: int = 0

    @property
    def total(self) -> int:
        return len(self.phone_hashes) + self.id_numbers + self.passports


def _classify(digits: str) -> str:
    if (len(digits) == 11 and digits.startswith("01")) or (len(digits) == 13 and digits.startswith("8801")):
        return "phone"
    if len(digits) in (10, 13, 17):
        return "id"
    return "phone"


def redact(text: str) -> Redaction:
    ascii_text = to_ascii_digits(text)
    spans: list[tuple[int, int, str]] = []
    out = Redaction(text="")

    for m in _NUMBERISH.finditer(ascii_text):
        digits = re.sub(r"\D", "", m.group())
        if not 10 <= len(digits) <= 17:
            continue
        kind = _classify(digits)
        if kind == "phone":
            tail = digits[-2:]
            out.phone_hashes.append(keyed_hash("phone:" + digits[-10:]))
            out.phone_tails.append(tail)
            spans.append((m.start(), m.end(), f"[ফোন/phone ••{tail}]"))
        else:
            out.id_numbers += 1
            spans.append((m.start(), m.end(), "[আইডি/ID redacted]"))

    for m in _PASSPORT.finditer(ascii_text):
        if any(s <= m.start() < e for s, e, _ in spans):
            continue
        # licence numbers like RL-D0142 never match (they contain a dash)
        out.passports += 1
        spans.append((m.start(), m.end(), "[পাসপোর্ট/passport redacted]"))

    pieces, last = [], 0
    for start, end, mask in sorted(spans):
        pieces.append(text[last:start])
        pieces.append(mask)
        last = end
    pieces.append(text[last:])
    out.text = "".join(pieces)
    return out
