"""Every sentence a worker reads about a result, in Bangla and English.

Reasons are fixed templates filled with values from the evidence record.
No model writes them, so an explanation can never contain a fact that is
not in the evidence. Wording rule: describe signals, never accuse anyone.
"""
from __future__ import annotations

from .text import fmt_number, fmt_taka

STATUS = {
    "active": {"bn": "সক্রিয়", "en": "active"},
    "suspended": {"bn": "স্থগিত", "en": "suspended"},
    "cancelled": {"bn": "বাতিল", "en": "cancelled"},
    "expired": {"bn": "মেয়াদোত্তীর্ণ", "en": "expired"},
}

MISSING = {
    "text_unreadable": (
        {"bn": "ছবির লেখা পড়া যায়নি", "en": "The text in the photo couldn't be read"},
        {"bn": "ভালো আলোতে, ফোন স্থির রেখে আবার ছবি তুলুন।", "en": "Take a new photo in good light, holding the phone steady."}),
    "image_blurry": (
        {"bn": "ছবিটি ঝাপসা, লেখা পড়া যায়নি", "en": "The photo is too blurry to read"},
        {"bn": "ভালো আলোতে, ফোন স্থির রেখে আবার ছবি তুলুন।", "en": "Take a new photo in good light, holding the phone steady."}),
    "ocr_unavailable": (
        {"bn": "এই সার্ভারে ছবির লেখা পড়ার ব্যবস্থা চালু নেই", "en": "Reading text from photos isn't switched on for this server"},
        {"bn": "বিজ্ঞাপনের লেখা কপি করে পেস্ট করুন।", "en": "Copy the ad's text and paste it instead."}),
    "pdf_no_text": (
        {"bn": "পিডিএফে পড়ার মতো লেখা নেই", "en": "The PDF has no readable text"},
        {"bn": "পাতাটির একটি ছবি তুলে পাঠান।", "en": "Send a photo of the page instead."}),
    "licence_missing": (
        {"bn": "লাইসেন্স নম্বর পাওয়া যায়নি", "en": "No licence number found"},
        {"bn": "এজেন্টের কাছে আরএল (RL) লাইসেন্স নম্বর লিখিতভাবে চান।", "en": "Ask the agent for their RL licence number in writing."}),
    "licence_unclear": (
        {"bn": "লাইসেন্স নম্বর পরিষ্কার পড়া যায়নি", "en": "The licence number couldn't be read clearly"},
        {"bn": "নম্বরটির কাছ থেকে আরেকটি ছবি তুলুন।", "en": "Take a closer photo of the number."}),
    "licence_near_match": (
        {"bn": "লাইসেন্স নম্বরটি তালিকার একটি নম্বরের প্রায় মতো, কিন্তু হুবহু এক নয়", "en": "The licence number is close to one in the list, but not the same"},
        {"bn": "নম্বরটির কাছ থেকে পরিষ্কার একটি ছবি তুলুন, অথবা নম্বরটি টাইপ করে পাঠান।", "en": "Take a clear close-up of the number, or type the number in."}),
    "licence_source_unverified": (
        {"bn": "লাইসেন্স তালিকার উৎস এখনো যাচাই হয়নি", "en": "The licence list hasn't been verified against its source yet"},
        {"bn": "সরকারি তালিকায় এজেন্সির লাইসেন্স নিজে দেখে নিন।", "en": "Look the agency up in the official list yourself."}),
    "country_missing": (
        {"bn": "কোন দেশে চাকরি, তা পাওয়া যায়নি", "en": "The destination country wasn't found"},
        {"bn": "কোন দেশে চাকরি, তা লিখিতভাবে জেনে নিন।", "en": "Get the destination country in writing."}),
    "fee_missing": (
        {"bn": "মোট খরচ লেখা নেই", "en": "The total cost isn't stated"},
        {"bn": "মোট কত টাকা লাগবে, তা লিখিতভাবে চান।", "en": "Ask for the total cost in writing."}),
}


def missing(code: str, **fill) -> dict:
    if code in MISSING:
        title, action = MISSING[code]
        return {"code": code, "title": title, "action": action}
    if code == "ceiling_missing":
        c = fill["country"]
        return {"code": code,
                "title": {"bn": f"{c['bn']}-এর জন্য সরকারি খরচের সীমা আমাদের তালিকায় নেই",
                          "en": f"We don't have the legal cost limit for {c['en']} yet"},
                "action": {"bn": "সরকারি কোনো উৎস থেকে এই দেশের খরচের সীমা জেনে নিন।",
                           "en": "Ask an official source for the cost limit for this country."}}
    if code == "ceiling_unverified":
        c = fill["country"]
        return {"code": code,
                "title": {"bn": f"{c['bn']}-এর খরচের সীমার উৎস এখনো যাচাই হয়নি",
                          "en": f"The cost limit for {c['en']} hasn't been verified against its source yet"},
                "action": {"bn": "খরচ তালিকার সীমার মধ্যে আছে। উৎস যাচাই হলে তবেই নিশ্চিত বলা যাবে।",
                           "en": "The cost is within the limit on file. We can only confirm it once that limit is verified."}}
    raise KeyError(code)


def sig_licence_not_active(licence: str, status: str) -> dict:
    s = STATUS.get(status, {"bn": status, "en": status})
    return {"code": "licence_not_active", "severity": "high",
            "title": {"bn": "লাইসেন্স সক্রিয় নয়", "en": "Licence is not active"},
            "reason": {"bn": f"লাইসেন্স নম্বর {licence} তালিকায় আছে, কিন্তু এর অবস্থা: {s['bn']}।",
                       "en": f"Licence {licence} is in the list, but its status is: {s['en']}."}}


def sig_licence_not_found(licence: str) -> dict:
    return {"code": "licence_not_found", "severity": "high",
            "title": {"bn": "লাইসেন্স নম্বর তালিকায় নেই", "en": "Licence number not in the list"},
            "reason": {"bn": f"অফারে লেখা লাইসেন্স নম্বর {licence} লাইসেন্স তালিকায় পাওয়া যায়নি।",
                       "en": f"The licence number {licence} in the offer is not in the licence list."}}


def sig_licence_name_mismatch(licence: str, listed: dict, found: str) -> dict:
    return {"code": "licence_name_mismatch", "severity": "high",
            "title": {"bn": "লাইসেন্স নম্বরটি অন্য এজেন্সির নামে", "en": "Licence number is listed under another agency"},
            "reason": {"bn": f"লাইসেন্স {licence} তালিকায় \"{listed['bn']}\" নামে আছে, কিন্তু অফারে নাম \"{found}\"।",
                       "en": f"Licence {licence} is listed for \"{listed['en']}\", but the offer names \"{found}\"."}}


def sig_cost_above(fee: float, ceiling: float, country: dict) -> dict:
    multiple = fee / ceiling
    return {"code": "cost_above_ceiling", "severity": "high",
            "title": {"bn": "খরচ সরকারি সীমার বেশি", "en": "Cost is above the legal limit"},
            "reason": {"bn": f"অফারে খরচ {fmt_taka(fee, 'bn')}, যা {country['bn']}-এর সীমা {fmt_taka(ceiling, 'bn')}-এর {fmt_number(multiple, 'bn', 1)} গুণ।",
                       "en": f"The offer asks for {fmt_taka(fee, 'en')}, which is {fmt_number(multiple, 'en', 1)} times the {country['en']} limit of {fmt_taka(ceiling, 'en')}."}}


def sig_wording(phrases: list[str], titles: list[dict]) -> dict:
    shown = ", ".join(f"\"{p}\"" for p in phrases[:4])
    return {"code": "pressure_wording", "severity": "high",
            "title": {"bn": "চাপ দেওয়ার মতো ভাষা", "en": "Pressure wording"},
            "reason": {"bn": f"অফারে এমন কথা আছে: {shown}। ({'; '.join(t['bn'] for t in titles)})",
                       "en": f"The offer uses phrases like {shown}. ({'; '.join(t['en'] for t in titles)})"}}


def note_wording_medium(phrases: list[str]) -> dict:
    shown = ", ".join(f"\"{p}\"" for p in phrases[:3])
    return {"code": "wording_medium",
            "title": {"bn": "কিছু চাপের ভাষা আছে", "en": "Some pressure wording"},
            "reason": {"bn": f"অফারে আছে: {shown}। একা এটি ঝুঁকির লক্ষণ ধরা হয়নি।",
                       "en": f"The offer includes {shown}. On its own this is not counted as a high-risk signal."}}


def note_name_only(listed: dict, status: str) -> dict:
    s = STATUS.get(status, {"bn": status, "en": status})
    return {"code": "name_only_match",
            "title": {"bn": "শুধু নামের মিল পাওয়া গেছে", "en": "Matched by name only"},
            "reason": {"bn": f"তালিকায় \"{listed['bn']}\" নামে একটি এজেন্সি আছে (অবস্থা: {s['bn']})। লাইসেন্স নম্বর ছাড়া নিশ্চিত হওয়া যায় না এটি একই এজেন্সি।",
                       "en": f"The list has an agency called \"{listed['en']}\" (status: {s['en']}). Without the licence number we can't be sure it is the same agency."}}
