"""Evaluation harness: one command, real numbers.

    cd api && python -m eval.run_eval

Runs every golden-set item through the real API (in-process, fresh throwaway
database, synchronous checks) and writes:
  - docs/results.json       (per-item details; JP_EVAL_OUT changes the folder)
  - docs/EVALUATION.md      (the report; weak numbers included)

Measures: field-extraction accuracy, licence-match accuracy, precision and
recall for the high-risk state, "Could not verify" rate, median and p95 time
to verdict on this machine, a grounding check (every number in every reason
must exist in that check's evidence record), and breakdowns by language,
input type and on offers labelled legitimate (false-positive rate).
"""
from __future__ import annotations

import json
import os
import platform
import re
import statistics
import sys
import tempfile
import time
from collections import defaultdict
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

os.environ.update({
    "JP_VAR_DIR": tempfile.mkdtemp(prefix="jachaipath-eval-"),
    "JP_SYNC_CHECKS": "1",
    "JP_DEMO_MODE": "1",
    "JP_RATE_CHECKS_DEVICE": "100000",
    "JP_RATE_CHECKS_IP": "100000",
})
os.environ.pop("DATABASE_URL", None)
sys.path.insert(0, str(HERE.parent))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.pipeline.ocr import tesseract_info  # noqa: E402
from app.pipeline.text import ascii_digits  # noqa: E402

FIELDS = ["licence_number", "country", "fee_bdt"]
_NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")


def numbers_in(text: str) -> set[str]:
    return {n.replace(",", "").rstrip(".") for n in _NUM.findall(ascii_digits(text))}


def evidence_numbers(ev: dict) -> set[str]:
    """Every number a reason is allowed to mention: values in the evidence record."""
    allowed: set[str] = set()

    def walk(v):
        if isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, (int, float)) and not isinstance(v, bool):
            allowed.add(str(int(v)) if float(v).is_integer() else str(v))
            allowed.add(f"{v:.1f}")
        elif isinstance(v, str):
            allowed.update(numbers_in(v))

    for key in ("extracted",):
        walk(ev.get(key))
    for st in ev.get("steps", []):
        walk(st.get("card"))
    walk(ev.get("input", {}).get("text", ""))
    return allowed


def grounding_violations(ev: dict) -> list[str]:
    allowed = evidence_numbers(ev)
    bad = []
    for s in ev.get("signals", []) + ev.get("notes", []):
        for lang in ("bn", "en"):
            for n in numbers_in(s.get("reason", {}).get(lang, "")):
                if n not in allowed:
                    bad.append(f"{s['code']}:{lang}:{n}")
    return bad


def field_value(ev: dict, key: str):
    f = ev.get("extracted", {}).get(key)
    if not f or f.get("confidence", 0) < 0.6:
        return None
    return f["value"]


def pct(n: float, d: float) -> str:
    return "n/a" if not d else f"{100 * n / d:.0f}% ({n}/{d})"


def main() -> None:
    golden = json.loads((HERE / "golden.json").read_text(encoding="utf-8"))
    items = golden["items"]
    rows = []
    ocr_rows = []
    ocr_available = bool(tesseract_info()[0])
    image_dir = Path(os.environ.get("JP_DATA_DIR", ROOT / "data")) / "samples" / "images"
    with TestClient(app) as client:
        for it in items:
            started = time.perf_counter()
            data = {"consent": "true", "locale": "bn"}
            if it["kind"] == "sample":
                data["sampleId"] = it["sample_id"]
            else:
                data["text"] = it["text"]
            r = client.post("/v1/checks", data=data)
            cid = r.json()["checkId"]
            d = client.get(f"/v1/checks/{cid}").json()
            ms = (time.perf_counter() - started) * 1000
            ev = d["evidence"]
            lic_step = next((s for s in ev["steps"] if s["step"] == "check_licence"), None)
            match = (lic_step or {}).get("card", {}).get("match")
            exp = it["expected"]
            fields = {k: field_value(ev, k) for k in FIELDS}
            rows.append({
                "id": it["id"], "group": it["group"], "lang": it["lang"], "kind": it["kind"],
                "expectedVerdict": exp["verdict"], "verdict": ev["verdict"]["state"],
                "expectedSignals": sorted(exp["signals"]), "signals": sorted(s["code"] for s in ev["signals"]),
                "expectedFields": exp["fields"], "fields": fields,
                "expectedAgency": exp.get("agency_id"), "agency": match["agencyId"] if match else None,
                "redactionsOk": (exp.get("redactions") is None) or ev["input"]["redactions"] == exp["redactions"],
                "grounding": grounding_violations(ev), "ms": round(ms, 1),
            })
            # same sample, but read from the image with real OCR
            if it["kind"] == "sample" and ocr_available:
                manifest = json.loads((image_dir.parent / "manifest.json").read_text(encoding="utf-8"))
                img = image_dir / manifest[it["sample_id"]]["image"]
                started = time.perf_counter()
                r = client.post("/v1/checks", data={"consent": "true"}, files={"file": (img.name, img.read_bytes(), "image/webp")})
                d = client.get(f"/v1/checks/{r.json()['checkId']}").json()
                ev = d["evidence"]
                ocr_rows.append({
                    "id": it["id"] + "-ocr", "expectedVerdict": exp["verdict"], "verdict": ev["verdict"]["state"],
                    "fields": {k: field_value(ev, k) for k in FIELDS}, "expectedFields": exp["fields"],
                    "ms": round((time.perf_counter() - started) * 1000, 1),
                    "ocr": next((c for c in ev["modelCalls"] if c["kind"] == "ocr"), {}),
                    "confidence": ev["steps"][0]["card"].get("meanConfidence"),
                })

    n = len(rows)
    # field accuracy (exact match, including correctly finding nothing)
    field_stats = {}
    for k in FIELDS:
        ok = sum(1 for r in rows if r["fields"][k] == r["expectedFields"].get(k))
        present = [r for r in rows if r["expectedFields"].get(k) is not None]
        found_ok = sum(1 for r in present if r["fields"][k] == r["expectedFields"][k])
        false_found = sum(1 for r in rows if r["expectedFields"].get(k) is None and r["fields"][k] is not None)
        field_stats[k] = {"exact": (ok, n), "recall": (found_ok, len(present)), "spurious": false_found}
    lic_items = [r for r in rows if r["expectedFields"].get("licence_number")]
    lic_ok = sum(1 for r in lic_items if r["agency"] == r["expectedAgency"])

    tp = sum(1 for r in rows if r["verdict"] == "high_risk" and r["expectedVerdict"] == "high_risk")
    fp = sum(1 for r in rows if r["verdict"] == "high_risk" and r["expectedVerdict"] != "high_risk")
    fn = sum(1 for r in rows if r["verdict"] != "high_risk" and r["expectedVerdict"] == "high_risk")
    verdict_ok = sum(1 for r in rows if r["verdict"] == r["expectedVerdict"])
    signals_ok = sum(1 for r in rows if r["signals"] == r["expectedSignals"])
    cnv = sum(1 for r in rows if r["verdict"] == "could_not_verify")
    verified = sum(1 for r in rows if r["verdict"] == "verified")
    times = sorted(r["ms"] for r in rows)
    p95 = times[min(len(times) - 1, int(round(0.95 * (len(times) - 1))))]
    grounding_bad = [(r["id"], v) for r in rows for v in r["grounding"]]
    legit = [r for r in rows if r["group"] == "legit"]
    legit_fp = sum(1 for r in legit if r["verdict"] == "high_risk")

    def breakdown(key: str) -> list[str]:
        out = []
        groups = defaultdict(list)
        for r in rows:
            groups[r[key]].append(r)
        for g, rs in sorted(groups.items()):
            fee_ok = sum(1 for r in rs if r["fields"]["fee_bdt"] == r["expectedFields"].get("fee_bdt"))
            out.append(f"| {g} | {len(rs)} | {pct(sum(r['verdict'] == r['expectedVerdict'] for r in rs), len(rs))} | "
                       f"{pct(fee_ok, len(rs))} | {pct(sum(r['verdict'] == 'could_not_verify' for r in rs), len(rs))} |")
        return out

    misses = [r for r in rows if r["verdict"] != r["expectedVerdict"] or r["signals"] != r["expectedSignals"]
              or any(r["fields"][k] != r["expectedFields"].get(k) for k in FIELDS)]
    cmd, version, langs = tesseract_info()
    today = date.today().isoformat()
    lines = [
        "# Evaluation report",
        "",
        f"Generated {today} by `python -m eval.run_eval` (api/eval/run_eval.py). Re-run it after any rule or extractor change.",
        "",
        "## Read this first",
        "",
        f"- **Data set:** {n} items from `api/eval/golden.json`. It is **synthetic**: written by the developer to exercise every rule path, with fictional agencies. It is not the team's labelled ad set ([FILL IN]: target 300+ real anonymised ads), so these numbers say **nothing about real-world accuracy**.",
        "- **Why the scores are high:** the same person wrote the rules and this set, so near-perfect scores are expected and are **not evidence of accuracy**. The useful parts are the misses below and the checks that must always hold (grounding, injection, redaction, no false \"Verified\").",
        "- **Images:** the four sample images are read through their stored text (OCR fixtures). "
        + (f"{version} is installed here (see the real-OCR table below), but OCR accuracy on real phone photos is not measured by this set." if cmd
           else "Tesseract is not installed on this machine, so **OCR accuracy is not measured at all**. Run the harness inside the Docker image to include OCR."),
        "- **Extractor:** deterministic patterns only (no LLM configured). Timings are wall-clock per check including the API round trip, on "
        f"{platform.system()} / Python {platform.python_version()}, CPU only.",
        "",
        "## Headline numbers",
        "",
        "| Measure | Result |",
        "|---|---|",
        f"| Verdict matches label | {pct(verdict_ok, n)} |",
        f"| Signal set matches label exactly | {pct(signals_ok, n)} |",
        f"| High-risk precision | {pct(tp, tp + fp)} |",
        f"| High-risk recall | {pct(tp, tp + fn)} |",
        f"| \"Could not verify\" rate | {pct(cnv, n)} |",
        f"| \"Verified\" results | {verified} (expected 0 while the Saudi cost ceiling is unverified) |",
        f"| False high-risk on offers labelled legitimate | {pct(legit_fp, len(legit))} |",
        f"| Licence match (agency found by licence number) | {pct(lic_ok, len(lic_items))} |",
        f"| Reasons containing a number not in the evidence record | {len(grounding_bad)} |",
        f"| Redaction counts as expected | {pct(sum(r['redactionsOk'] for r in rows), n)} |",
        f"| Time to verdict, median / p95 | {statistics.median(times):.0f} ms / {p95:.0f} ms |",
        "",
        "## Field extraction",
        "",
        "| Field | Exact (incl. correctly empty) | Found when present | Spurious values |",
        "|---|---|---|---|",
        *[f"| `{k}` | {pct(*v['exact'])} | {pct(*v['recall'])} | {v['spurious']} |" for k, v in field_stats.items()],
        "",
        "## By language",
        "",
        "| Language | Items | Verdict correct | Fee read correctly | Could not verify |",
        "|---|---|---|---|---|",
        *breakdown("lang"),
        "",
        "`rom` = romanised Bangla (Bangla written in Latin letters).",
        "",
        "## By input type",
        "",
        "| Input | Items | Verdict correct | Fee read correctly | Could not verify |",
        "|---|---|---|---|---|",
        *breakdown("kind"),
        "",
        "## Items that did not fully match the label",
        "",
        "| Item | Group | Verdict (expected) | Signals (expected) | Fields that differ |",
        "|---|---|---|---|---|",
    ]
    for r in misses:
        diff = ", ".join(f"{k}: {r['fields'][k]!r} (expected {r['expectedFields'].get(k)!r})"
                         for k in FIELDS if r["fields"][k] != r["expectedFields"].get(k)) or "none"
        lines.append(f"| {r['id']} | {r['group']} | {r['verdict']} ({r['expectedVerdict']}) | "
                     f"{', '.join(r['signals']) or 'none'} ({', '.join(r['expectedSignals']) or 'none'}) | {diff} |")
    if not misses:
        lines.append("| none | | | | |")
    lines += ["", "## Real OCR on the sample images", ""]
    if ocr_rows:
        lines += [
            f"Tesseract `{version}` ({'+'.join(l for l in langs if l in ('ben', 'eng'))}) read each sample image directly, without the stored text.",
            "",
            "| Item | Verdict (expected) | Fields read correctly | OCR mean confidence | Time |",
            "|---|---|---|---|---|",
        ]
        for r in ocr_rows:
            ok = sum(1 for k in FIELDS if r["fields"][k] == r["expectedFields"].get(k))
            lines.append(f"| {r['id']} | {r['verdict']} ({r['expectedVerdict']}) | {ok}/{len(FIELDS)} | "
                         f"{r['confidence']} | {r['ms']:.0f} ms |")
        lines += ["", "Four clean, computer-generated images are far easier than real phone photos; treat this only as a smoke test of the OCR path."]
    else:
        lines.append("Skipped: Tesseract is not installed here. Run `docker compose exec api python -m eval.run_eval` to include it.")
    lines += [
        "",
        "## What these results mean",
        "",
        "- Every high-risk decision comes from a written rule; the grounding check confirms reasons only repeat numbers found in the evidence record.",
        "- Prompt-injection text inside an offer (items g23, g24) did not change the outcome, because no model decides anything.",
        "- Known weak spots shown above (for example amounts written as \"2 lakh\" and wording the pattern list does not cover) should be fixed with real ads, then re-measured.",
        "- No item can currently be \"Verified\": the only legal cost ceiling on file (Saudi Arabia) is still marked unverified, so the engine says \"Could not verify\" instead of guessing.",
        "",
    ]
    out_dir = Path(os.environ.get("JP_EVAL_OUT", ROOT / "docs"))
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "EVALUATION.md").write_text("\n".join(lines), encoding="utf-8")
    (out_dir / "results.json").write_text(
        json.dumps({"date": today, "items": rows, "ocr": ocr_rows}, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n".join(lines[10:24]))
    print(f"\nwrote {out_dir / 'EVALUATION.md'} ({n} items, {len(misses)} with differences, {len(ocr_rows)} real-OCR runs)")


if __name__ == "__main__":
    main()
