"""Text helpers: Unicode normalisation, digits, amounts and formatting."""
from __future__ import annotations

import re
import unicodedata

BN_DIGITS = "০১২৩৪৫৬৭৮৯"
_TO_ASCII = str.maketrans(BN_DIGITS, "0123456789")
_TO_BN = str.maketrans("0123456789", BN_DIGITS)

AMOUNT_RE = re.compile(r"(?<![\d,.])(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)(?![\d,])")


def nfc(text: str) -> str:
    """NFC, so 'য়' typed two ways compares equal."""
    return unicodedata.normalize("NFC", text or "")


def ascii_digits(text: str) -> str:
    return text.translate(_TO_ASCII)


def norm(text: str) -> str:
    """Comparable form: NFC, ASCII digits, lower case, single spaces."""
    return re.sub(r"\s+", " ", ascii_digits(nfc(text))).strip().lower()


def parse_amount(raw: str) -> float | None:
    try:
        return float(raw.replace(",", ""))
    except ValueError:
        return None


def _group_international(n: int) -> str:
    return f"{n:,}"


def _group_lakh(n: int) -> str:
    s = str(n)
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts) + "," + tail


def fmt_number(value: float, lang: str, decimals: int = 0) -> str:
    if decimals:
        s = f"{value:.{decimals}f}"
        whole, frac = s.split(".")
        grouped = _group_lakh(int(whole)) if lang == "bn" else _group_international(int(whole))
        s = f"{grouped}.{frac}"
    else:
        n = int(round(value))
        s = _group_lakh(n) if lang == "bn" else _group_international(n)
    return s.translate(_TO_BN) if lang == "bn" else s


def fmt_taka(value: float, lang: str) -> str:
    return f"{fmt_number(value, 'bn')} টাকা" if lang == "bn" else f"Tk {fmt_number(value, 'en')}"


def both(fn, *args, **kwargs) -> dict[str, str]:
    """Run a (lang, ...) formatter for bn and en."""
    return {"bn": fn("bn", *args, **kwargs), "en": fn("en", *args, **kwargs)}
