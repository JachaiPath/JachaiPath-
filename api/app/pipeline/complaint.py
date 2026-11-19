"""Complaint draft built only from the evidence record.

The draft is generated on request and never stored. It describes what the
offer says and which signals were found; it never accuses anyone. The worker
edits it before sending and decides whether to add their name.
"""
from __future__ import annotations

from typing import Any

from .text import fmt_taka


def _field(rec: dict, key: str) -> Any:
    f = (rec.get("extracted") or {}).get(key) or {}
    return f.get("value") if f.get("confidence", 0) >= 0.6 else None


def _label(rec: dict, key: str, lang: str) -> str | None:
    f = (rec.get("extracted") or {}).get(key) or {}
    if f.get("confidence", 0) < 0.6:
        return None
    return (f.get("display") or {}).get(lang) or (str(f["value"]) if f.get("value") is not None else None)


def build(rec: dict, lang: str, channels: list[dict]) -> dict[str, Any]:
    bn = lang == "bn"
    unknown = "জানা নেই" if bn else "not known"
    agency = _field(rec, "agency_name") or ("অজানা এজেন্সি" if bn else "an unknown agency")
    lines_offer = [
        (("এজেন্সি", "Agency"), _field(rec, "agency_name")),
        (("লাইসেন্স নম্বর", "Licence number"), _field(rec, "licence_number")),
        (("দেশ", "Country"), _label(rec, "country", lang)),
        (("কাজ", "Job"), _label(rec, "job", lang)),
        (("চাওয়া খরচ", "Cost asked"), fmt_taka(_field(rec, "fee_bdt"), lang) if _field(rec, "fee_bdt") else None),
    ]
    offer = "\n".join(f"- {(l[0] if bn else l[1])}: {v or unknown}" for l, v in lines_offer)
    signals = rec.get("signals") or []
    missing = rec.get("missing") or []
    found = "\n".join(f"- {s['title'][lang]}: {s.get('reason', {}).get(lang, '')}".rstrip(": ") for s in signals)
    gaps = "\n".join(f"- {m['title'][lang]}" for m in missing)
    ref = rec.get("checkId", "")
    date = (rec.get("completedAt") or "")[:10]

    if bn:
        subject = f"বিদেশে চাকরির অফার যাচাইয়ের অনুরোধ: {agency}"
        body = (
            "মাননীয় কর্মকর্তা,\n\n"
            "আমি বিদেশে চাকরির একটি অফার পেয়েছি। যাচাইপথ দিয়ে দেখে নিচের তথ্য পাওয়া গেছে। "
            "অনুগ্রহ করে বিষয়টি খতিয়ে দেখুন।\n\n"
            f"অফারের তথ্য:\n{offer}\n\n"
            + (f"পাওয়া ঝুঁকির লক্ষণ:\n{found}\n\n" if found else "")
            + (f"যা যাচাই করা যায়নি:\n{gaps}\n\n" if gaps else "")
            + f"যাচাইপথ রেফারেন্স: {ref} ({date})\n\n"
            "[ইচ্ছা হলে এখানে আপনার নাম ও যোগাযোগ লিখুন]\n"
        )
    else:
        subject = f"Request to review an overseas job offer: {agency}"
        body = (
            "Dear officer,\n\n"
            "I received an overseas job offer. I checked it with JachaiPath and it showed the details below. "
            "Please look into it.\n\n"
            f"Offer details:\n{offer}\n\n"
            + (f"Warning signs found:\n{found}\n\n" if found else "")
            + (f"What could not be verified:\n{gaps}\n\n" if gaps else "")
            + f"JachaiPath reference: {ref} ({date})\n\n"
            "[Add your name and contact here if you wish]\n"
        )
    return {"subject": subject, "body": body, "channels": channels}
