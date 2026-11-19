"""Browser build entry point: the server's check pipeline for text input, without a server.

Same steps as app/pipeline/runner.py for pasted text / OCR text: redact -> regex extraction ->
licence, cost, route and wording rules -> verdict table. No language model, no classifier
(the server's cpu/gpu profiles add those; here the rules run on their own). The rule rows are
built from /data exactly like app/seed.py does in demo mode.
"""
from __future__ import annotations

import json
from typing import Any

from .config import settings
from .countries import all_countries
from .models import RuleRow
from .pipeline import messages as M
from .pipeline.extract import add_contact_phone, extract
from .pipeline.text import nfc
from .pipeline.tools import StepResult, cost_check, licence_lookup, route_check, wording_signal_score
from .pipeline.verdict import decide
from .privacy import redact
from .rules_store import Snapshot

_SRC_KEYS = {"source_name", "source_url", "source_date", "verified", "entered_by", "demo", "note", "row_key"}
_snap: Snapshot | None = None


def _row(table: str, key: str, data: dict, src: dict) -> RuleRow:
    return RuleRow(table_name=table, row_key=key, data=data, source_name_bn=src["source_name"]["bn"],
                   source_name_en=src["source_name"]["en"], source_url=src.get("source_url"),
                   source_date=src["source_date"], verified=bool(src.get("verified")), demo=bool(src.get("demo")),
                   note=src.get("note"), entered_by=src.get("entered_by", "seed"))


def snapshot() -> Snapshot:
    global _snap
    if _snap is not None:
        return _snap
    tables: dict[str, list[RuleRow]] = {t: [] for t in ["licence_snapshot", "route_rules", "text_signals",
                                                         "complaint_channels", "cost_ceilings", "exchange_rates"]}
    for name in ["licence_snapshot", "route_rules", "text_signals", "complaint_channels"]:
        doc = json.loads((settings.data_dir / "rules" / f"{name}.json").read_text(encoding="utf-8"))
        for r in doc["rows"]:
            data = {k: v for k, v in r.items() if k not in _SRC_KEYS}
            if name == "text_signals":
                data["thresholds"] = doc["thresholds"]
            tables[name].append(_row(name, r["row_key"], data, r))
    for c in all_countries().values():
        cfg = c.raw
        if cfg.get("cost_ceiling"):
            cc = cfg["cost_ceiling"]
            tables["cost_ceilings"].append(_row("cost_ceilings", c.code, {"amount_bdt": cc["amount_bdt"], "country": c.code}, cc))
        er = cfg.get("exchange_rate")
        if er and not any(r.row_key == c.currency for r in tables["exchange_rates"]):
            tables["exchange_rates"].append(_row("exchange_rates", c.currency,
                                                 {"bdt_per_unit": er["bdt_per_unit"], "currency": c.currency}, er))
    _snap = Snapshot(versions={t: 1 for t in tables}, rows=tables)
    return _snap


def check(text: str, quality: float = 1.0, source: str = "text", blurry: bool = False) -> dict[str, Any]:
    """One check. `quality` is the OCR mean confidence (0..1) for photos, 1.0 for typed text.
    `blurry`: the photo failed the blur check (the blurry sample), as on the server."""
    snap = snapshot()
    countries = all_countries()
    red = redact(nfc(text or ""))
    read = StepResult("read_image")
    read.card = {"engine": source, "outcome": "ok" if red.text.strip() else "empty",
                 "meanConfidence": round(quality, 3),
                 "redactions": {"phones": len(red.phone_hashes), "ids": red.id_numbers, "passports": red.passports}}
    steps = [read]
    extracted: dict[str, Any] = {}
    if blurry:
        read.card["outcome"] = "blurry"
        read.need(M.missing("image_blurry"))
    elif not red.text.strip():
        read.need(M.missing("text_unreadable"))
    if read.card["outcome"] == "ok":
        ex = extract(red.text, countries, [r.data for r in snap.rows["licence_snapshot"]], quality=quality)
        add_contact_phone(ex, red.phone_tails, red.phone_hashes)
        extracted = ex.to_record()
        steps += [licence_lookup(ex, snap), cost_check(ex, snap, countries), route_check(red.text, snap),
                  wording_signal_score(red.text, snap, None)]
    verdict = decide(steps)
    sources: dict[str, dict] = {}
    for st in steps:
        for s in st.sources:
            sources[s["id"]] = s
    return {"verdict": verdict, "signals": [s for st in steps for s in st.signals],
            "missing": [m for st in steps for m in st.missing], "notes": [n for st in steps for n in st.notes],
            "sources": list(sources.values()), "extracted": extracted, "steps": [st.to_record() for st in steps],
            "input": {"text": red.text, "redactions": read.card["redactions"]}}


def check_json(text: str, quality: float = 1.0, source: str = "text", blurry: bool = False) -> str:
    return json.dumps(check(text, quality, source, blurry), ensure_ascii=False, default=str)
