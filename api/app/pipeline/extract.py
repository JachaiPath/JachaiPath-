"""Field extraction into a strict schema.

Primary extractor: deterministic patterns (works offline on a CPU-only
machine). Optional: an LLM fills only the fields the patterns missed, and
its answers are accepted only if they literally appear in the text
(see llm.py). The text is data, never instructions: nothing in it can
change what this code does.

Each field: value, confidence (0..1), method and the snippet it came from.
Fields below MIN_CONFIDENCE are treated as unreadable, never guessed.
"""
from __future__ import annotations

import difflib
import re
from dataclasses import asdict, dataclass, field
from typing import Any

from ..countries import Country
from .text import AMOUNT_RE, ascii_digits, nfc, norm, parse_amount

MIN_CONFIDENCE = 0.6

JOBS: dict[str, tuple[list[str], dict[str, str]]] = {
    "electrician": (["electrician", "ইলেকট্রিশিয়ান", "ইলেক্ট্রিশিয়ান"], {"bn": "ইলেকট্রিশিয়ান", "en": "Electrician"}),
    "driver": (["driver", "ড্রাইভার", "গাড়িচালক"], {"bn": "গাড়িচালক", "en": "Driver"}),
    "factory_worker": (["production operator", "factory worker", "factory", "কারখানা শ্রমিক", "কারখানা"],
                       {"bn": "কারখানা শ্রমিক", "en": "Factory worker"}),
    "construction_worker": (["construction worker", "নির্মাণ শ্রমিক", "রাজমিস্ত্রি", "mason"],
                            {"bn": "নির্মাণ শ্রমিক", "en": "Construction worker"}),
    "cleaner": (["cleaner", "ক্লিনার", "পরিচ্ছন্নতা কর্মী"], {"bn": "পরিচ্ছন্নতা কর্মী", "en": "Cleaner"}),
    "domestic_worker": (["housemaid", "domestic worker", "গৃহকর্মী"], {"bn": "গৃহকর্মী", "en": "Domestic worker"}),
    "plumber": (["plumber", "প্লাম্বার"], {"bn": "প্লাম্বার", "en": "Plumber"}),
    "welder": (["welder", "ওয়েল্ডার"], {"bn": "ওয়েল্ডার", "en": "Welder"}),
}
SALARY_WORDS = ["basic salary", "salary", "wage", "মাসিক বেতন", "বেতন"]
FEE_WORDS = ["service charge", "মোট খরচ", "খরচ", "fee", "cost", "charge", "প্যাকেজ", "টাকা লাগবে"]
TAKA_WORDS = ["টাকা", "bdt", "tk", "taka", "৳"]
VISIT_WORDS = ["visit visa", "tourist visa", "ভিজিট ভিসা", "ট্যুরিস্ট ভিসা", "ভ্রমণ ভিসা"]
WORK_WORDS = ["work visa", "employment visa", "ওয়ার্ক ভিসা", "কাজের ভিসা"]
CHANNEL_WORDS = {"whatsapp": ["whatsapp", "হোয়াটসঅ্যাপ"], "imo": ["imo", "ইমো"], "messenger": ["messenger", "মেসেঞ্জার"]}
AGENCY_SUFFIX_EN = r"(?:Overseas|Recruiting|Recruitment|Manpower|International|Travels?|Agency|Employment Services)"
AGENCY_SUFFIX_BN = ["ওভারসিজ", "রিক্রুটিং", "ম্যানপাওয়ার", "ট্রাভেলস", "ইন্টারন্যাশনাল", "এমপ্লয়মেন্ট"]
# Digits may be OCR-confused with O / I / l ("RL-DO142"); those reads get lower confidence.
LICENCE_RE = re.compile(r"\bR\s*L\s*[-–:.]?\s*([A-Z])?\s*[-–]?\s*([0-9OoIl]{2,5})\b", re.IGNORECASE)
_OCR_DIGITS = str.maketrans("OoIl", "0011")
LICENCE_KEYWORD_RE = re.compile(r"(?:licen[cs]e|লাইসেন্স)\s*(?:no\.?|number|নং|নম্বর)?\s*[:.\-]?\s*(\d{3,5})\b", re.IGNORECASE)


@dataclass
class Field:
    value: Any
    confidence: float
    method: str
    snippet: str = ""
    display: dict[str, str] | None = None

    @property
    def clear(self) -> bool:
        return self.value is not None and self.confidence >= MIN_CONFIDENCE


@dataclass
class Extraction:
    fields: dict[str, Field] = field(default_factory=dict)
    source_quality: float = 1.0  # 1.0 = typed/pasted text; < 1 = read by OCR (can contain misreads)

    def get(self, key: str) -> Field | None:
        f = self.fields.get(key)
        return f if f and f.clear else None

    def to_record(self) -> dict[str, Any]:
        return {k: asdict(v) for k, v in self.fields.items()}


def _snippet(text: str, start: int, end: int, pad: int = 24) -> str:
    return text[max(0, start - pad): min(len(text), end + pad)].replace("\n", " ").strip()


def _find_any(haystack: str, needles: list[str]) -> tuple[int, str] | None:
    best = None
    for n in (nfc(x).lower() for x in needles):
        i = haystack.find(n)
        if i >= 0 and (best is None or i < best[0]):
            best = (i, n)
    return best


def normalise_licence(letter: str | None, digits: str) -> str:
    return f"RL-{(letter or '').upper()}{digits.zfill(4)}"


def extract(text: str, countries: dict[str, Country], licence_rows: list[dict], quality: float = 1.0) -> Extraction:
    """`quality` scales every confidence: 1.0 for typed/pasted text, the OCR mean otherwise."""
    out = Extraction(source_quality=max(0.0, min(1.0, quality)))
    raw = nfc(text)
    asc = ascii_digits(raw)
    low = asc.lower()
    q = max(0.0, min(1.0, quality))

    # licence number
    m = next((x for x in LICENCE_RE.finditer(asc) if sum(c.isdigit() for c in x.group(2)) >= 2), None)
    if m:
        digits = m.group(2).translate(_OCR_DIGITS)
        corrected = digits != m.group(2)
        out.fields["licence_number"] = Field(normalise_licence(m.group(1), digits), (0.75 if corrected else 0.95) * q,
                                             "pattern+ocr_fix" if corrected else "pattern", _snippet(raw, m.start(), m.end()))
    else:
        m = LICENCE_KEYWORD_RE.search(asc)
        if m:
            out.fields["licence_number"] = Field(normalise_licence(None, m.group(1)), 0.8 * q, "pattern",
                                                 _snippet(raw, m.start(), m.end()))

    # agency name: known names first, then fuzzy, then a generic company pattern
    for row in licence_rows:
        for key in ("name_en", "name_bn"):
            name = norm(row[key]).removesuffix(" ltd.").removesuffix(" ltd")
            i = low.find(name)
            if name and i >= 0:
                out.fields["agency_name"] = Field(raw[i:i + len(name)].strip(), 0.95 * q, "known_name",
                                                  _snippet(raw, i, i + len(name)))
                break
        if "agency_name" in out.fields:
            break
    if "agency_name" not in out.fields:
        lines = [l.strip() for l in raw.splitlines() if 3 <= len(l.strip()) <= 80]
        best = (0.0, "", "")
        for line in lines:
            for row in licence_rows:
                for key in ("name_en", "name_bn"):
                    r = difflib.SequenceMatcher(None, norm(line), norm(row[key])).ratio()
                    if r > best[0]:
                        best = (r, line, row[key])
        if best[0] >= 0.85:
            out.fields["agency_name"] = Field(best[1], round(best[0] * 0.9 * q, 3), "fuzzy_name", best[1])
        else:
            m = re.search(rf"\b([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){{0,4}}\s+{AGENCY_SUFFIX_EN}(?:\s+(?:Ltd|Limited)\.?)?)",
                          asc, re.IGNORECASE)
            if m and not m.group(1).lower().startswith(("our ", "the ", "with ")):
                out.fields["agency_name"] = Field(m.group(1).strip(), 0.75 * q, "company_pattern",
                                                  _snippet(raw, m.start(), m.end()))
            else:
                for line in lines:
                    if any(nfc(sfx) in line for sfx in AGENCY_SUFFIX_BN):
                        out.fields["agency_name"] = Field(line, 0.7 * q, "company_pattern", line)
                        break

    # destination country (first mention wins)
    found = None
    for c in countries.values():
        for alias in c.aliases:
            i = low.find(alias)
            if i >= 0 and (found is None or i < found[0]):
                found = (i, c, alias)
    if found:
        i, c, alias = found
        out.fields["country"] = Field(c.code, 0.9 * q, "alias", _snippet(raw, i, i + len(alias)), c.name)

    # job
    for job_id, (words, label) in JOBS.items():
        hit = _find_any(low, words)
        if hit:
            out.fields["job"] = Field(job_id, 0.85 * q, "keyword", _snippet(raw, hit[0], hit[0] + len(hit[1])), label)
            break

    # amounts
    amounts = [(m.start(), m.end(), parse_amount(m.group(1))) for m in AMOUNT_RE.finditer(asc)]
    amounts = [a for a in amounts if a[2] is not None]

    def near(start: int, end: int, words: list[str], before: int, after: int) -> bool:
        window = low[max(0, start - before): min(len(low), end + after)]
        return any(nfc(w).lower() in window for w in words)

    # salary: first amount after a salary word
    salary = None
    for w in SALARY_WORDS:
        i = low.find(nfc(w).lower())
        if i < 0:
            continue
        for s, e, v in amounts:
            if i < s <= i + len(w) + 40 and v and v < 100_000:
                salary = (s, e, v)
                break
        if salary:
            break
    if salary:
        s, e, v = salary
        window = low[max(0, s - 12): e + 30]
        currency = None
        cc = out.get("country")
        if cc and any(w in window for w in countries[cc.value].currency_words):
            currency = countries[cc.value].currency
        else:
            for c in countries.values():
                if any(w in window.split() or (len(w) > 3 and w in window) for w in c.currency_words):
                    currency = c.currency
                    break
        out.fields["salary"] = Field({"amount": v, "currency": currency}, (0.85 if currency else 0.65) * q,
                                     "pattern", _snippet(raw, s, e))

    # fee: largest taka amount near a fee word; otherwise the largest taka amount (lower confidence)
    taka = [(s, e, v) for s, e, v in amounts if v and v >= 1000 and near(s, e, TAKA_WORDS, 6, 8)
            and not (salary and s == salary[0])]
    with_ctx = [a for a in taka if near(a[0], a[1], FEE_WORDS, 90, 0)]
    pick = max(with_ctx, key=lambda a: a[2]) if with_ctx else (max(taka, key=lambda a: a[2]) if taka else None)
    if pick:
        conf = (0.9 if with_ctx else 0.6) * q
        out.fields["fee_bdt"] = Field(pick[2], conf, "pattern", _snippet(raw, pick[0], pick[1]))

    # visa type
    if _find_any(low, VISIT_WORDS):
        out.fields["visa_type"] = Field("visit", 0.85 * q, "keyword", "",
                                        {"bn": "ভিজিট/ট্যুরিস্ট ভিসা", "en": "Visit / tourist visa"})
    elif _find_any(low, WORK_WORDS):
        out.fields["visa_type"] = Field("work", 0.85 * q, "keyword", "", {"bn": "কাজের ভিসা", "en": "Work visa"})

    # contact channel (the number itself is redacted elsewhere)
    for ch, words in CHANNEL_WORDS.items():
        if _find_any(low, words):
            out.fields["contact_channel"] = Field(ch, 0.8 * q, "keyword")
            break
    return out


# ---------------------------------------------------------------- language-model fill
def _grounded_digits(value: float, asc_text: str) -> bool:
    digits_only = "".join(ch for ch in asc_text if ch.isdigit())
    return float(value).is_integer() and str(int(value)) in digits_only


def merge_llm(ex: Extraction, found: dict[str, Any], text: str, countries: dict[str, Country],
              quality: float = 1.0) -> dict[str, str]:
    """Fill only the fields the patterns missed, and only with values that literally appear in the
    text (grounding). The model never overrides a pattern match. Returns what happened per field,
    for the evidence record."""
    raw = nfc(text)
    asc = ascii_digits(raw)
    low = asc.lower()
    q = max(0.0, min(1.0, quality))
    report: dict[str, str] = {}

    def take(key: str, f: Field) -> None:
        if ex.get(key):
            same = ex.fields[key].value == f.value
            report[key] = "agrees_with_pattern" if same else "pattern_kept"
        else:
            ex.fields[key] = f
            report[key] = "accepted"

    for key, value in found.items():
        if value is None:
            continue
        if key == "agency_name":
            v = " ".join(str(value).split())
            if len(norm(v)) >= 3 and norm(v) in norm(raw):
                i = low.find(v.lower())
                take(key, Field(v, 0.7 * q, "llm", _snippet(raw, i, i + len(v)) if i >= 0 else ""))
            else:
                report[key] = "not_in_text"
        elif key == "licence_number":
            m = LICENCE_RE.search(ascii_digits(str(value)))
            if m and m.group(2).isdigit() and m.group(2) in asc:
                take(key, Field(normalise_licence(m.group(1), m.group(2)), 0.7 * q, "llm"))
            else:
                report[key] = "not_in_text"
        elif key == "country":
            c = countries.get(str(value))
            if c and any(a in low for a in c.aliases):
                take(key, Field(c.code, 0.75 * q, "llm", "", c.name))
            else:
                report[key] = "not_in_text"
        elif key == "job":
            if value in JOBS and _find_any(low, JOBS[value][0]):
                take(key, Field(value, 0.7 * q, "llm", "", JOBS[value][1]))
            else:
                report[key] = "not_in_text"
        elif key == "fee_bdt":
            if _grounded_digits(value, asc) and value >= 1000:
                take(key, Field(float(value), 0.65 * q, "llm"))
            else:
                report[key] = "not_in_text"
        elif key == "salary_amount":
            cur = str(found.get("salary_currency") or "").upper()
            if _grounded_digits(value, asc) and any(c.currency == cur for c in countries.values()):
                take("salary", Field({"amount": float(value), "currency": cur}, 0.65 * q, "llm"))
            else:
                report["salary"] = "not_in_text"
        elif key == "visa_type":
            words = VISIT_WORDS if value == "visit" else WORK_WORDS
            if _find_any(low, words):
                take(key, Field(value, 0.7 * q, "llm"))
            else:
                report[key] = "not_in_text"
    return report


def add_contact_phone(ex: Extraction, phone_tails: list[str], phone_hashes: list[str]) -> None:
    """Phones are found by the redaction regex before anything else sees the text. Only the
    masked last two digits and the keyed hash are kept, never the number."""
    if phone_hashes:
        ex.fields["contact_phone"] = Field({"masked": [f"••{t}" for t in phone_tails], "count": len(phone_hashes)},
                                           0.95, "pattern+redacted")
