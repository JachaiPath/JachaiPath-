"""Import the official recruiting-agency licence list into data/rules/licence_snapshot.official.json.

    python scripts/import_licence_list.py                 # fetch https://www.oep.gov.bd/agencies
    python scripts/import_licence_list.py --html page.html  # or parse a saved copy

Source: the Overseas Employment Platform agency list (columns: licence no., agent name, address,
office phone, licence status, licence validity date). Kept per row: licence number, name, status,
validity date, district and division (from the address). Addresses and phone numbers are dropped.

Rows are written with `verified: false`: they were copied automatically, and the team still has to
confirm that this page is the authoritative BMET list and that its terms allow reuse [VERIFY].
While unverified, a listed active agency gives "Could not verify" (never "Verified"); a listed
cancelled / expired / suspended status and a number missing from the list still raise high-risk
signals, as with any other rule row. The file is loaded only when JP_DEMO_MODE=0.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
URL = "https://www.oep.gov.bd/agencies"
OUT = ROOT / "data" / "rules" / "licence_snapshot.official.json"
STATUS = {"active": "active", "expired": "expired", "cancelled": "cancelled", "canceled": "cancelled",
          "suspended": "suspended", "suspend": "suspended"}
DIVISIONS = {"dhaka": "ঢাকা", "chattagram": "চট্টগ্রাম", "chattogram": "চট্টগ্রাম", "chittagong": "চট্টগ্রাম",
             "rajshahi": "রাজশাহী", "khulna": "খুলনা", "barishal": "বরিশাল", "barisal": "বরিশাল",
             "sylhet": "সিলেট", "rangpur": "রংপুর", "mymensingh": "ময়মনসিংহ"}


def cells(row: str) -> list[str]:
    return [html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c))).strip()
            for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", type=Path)
    args = ap.parse_args()
    if args.html:
        page = args.html.read_text(encoding="utf-8", errors="replace")
    else:
        import httpx

        page = httpx.get(URL, timeout=120, headers={"User-Agent": "JachaiPath licence-list import"}).text
    headers = [re.sub(r"<[^>]+>", "", h).strip().lower() for h in re.findall(r"<th[^>]*>(.*?)</th>", page, re.S)]
    want = ["license no", "agent name", "address", "license status", "license validity date"]
    if not all(w in headers for w in want):
        sys.exit(f"the page layout changed: headers are {headers}")
    idx = {w: headers.index(w) for w in want}
    today = date.today().isoformat()
    rows, skipped, seen = [], 0, set()
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S):
        c = cells(tr)
        if len(c) < len(headers):
            continue
        m = re.fullmatch(r"RL\s*-?\s*(\d{1,5})", c[idx["license no"]], re.I)
        status = STATUS.get(c[idx["license status"]].strip().lower())
        if not m or not status or not c[idx["agent name"]]:
            skipped += 1
            continue
        number = f"RL-{m.group(1).zfill(4)}"
        if number in seen:
            skipped += 1
            continue
        seen.add(number)
        parts = [p.strip() for p in c[idx["address"]].split(",") if p.strip()]
        district = parts[-3] if len(parts) >= 3 else ""
        division = parts[-2] if len(parts) >= 2 else ""
        try:
            valid = datetime.strptime(c[idx["license validity date"]], "%d/%b/%Y").date().isoformat()
        except ValueError:
            valid = None
        name = " ".join(c[idx["agent name"]].split())
        rows.append({
            "row_key": f"OEP-{m.group(1).zfill(4)}", "agency_id": f"OEP-{m.group(1).zfill(4)}",
            "name_en": name, "name_bn": name,  # the list gives English names only
            "licence_number": number, "status": status, "valid_until": valid,
            "district": {"en": district, "bn": district},
            "division": {"en": division, "bn": DIVISIONS.get(division.lower(), division)},
            "source_name": {"bn": "ওভারসিজ এমপ্লয়মেন্ট প্ল্যাটফর্ম: এজেন্সি তালিকা",
                            "en": "Overseas Employment Platform: agency list"},
            "source_url": URL, "source_date": today, "verified": False, "entered_by": "import_licence_list.py",
            "demo": False,
            "note": "Copied automatically. [VERIFY] that this is the authoritative BMET list and that reuse is allowed, "
                    "then mark rows verified in Admin > Rule tables.",
        })
    if len(rows) < 100:
        sys.exit(f"only {len(rows)} rows parsed ({skipped} skipped): not writing")
    OUT.write_text(json.dumps({"table": "licence_snapshot", "version": 1, "fetched": today, "source_url": URL,
                               "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    by = {}
    for r in rows:
        by[r["status"]] = by.get(r["status"], 0) + 1
    print(f"wrote {OUT} : {len(rows)} agencies {by}; skipped {skipped} rows")
    return 0


if __name__ == "__main__":
    sys.exit(main())
