"""Runs one check: read -> extract -> licence -> cost -> route -> wording -> verdict.

Each step's status is committed as it finishes so the worker's screen can
tick it off. The full evidence record is saved at the end. The uploaded
image is deleted in every case unless the worker asked to keep it.
"""
from __future__ import annotations

import json
import logging
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

from ..config import settings
from ..countries import all_countries
from ..db import SessionLocal
from ..models import Check, EvidenceRecord, ModelCall, utcnow
from ..privacy import redact
from ..rules_store import snapshot
from . import messages as M
from .extract import JOBS, LICENCE_RE, Extraction, Field, extract, normalise_licence
from .fingerprint import simhash
from .llm import extract_with_llm
from .ocr import OcrResult, ocr_image, read_pdf
from .text import ascii_digits, nfc
from .tools import StepResult, cost_check, licence_lookup, route_check, wording_signal_score
from .verdict import decide

log = logging.getLogger("jachaipath.pipeline")
ENGINE_VERSION = "0.1.0"
STEPS = ["read_image", "find_agency", "check_licence", "check_cost", "check_route", "check_wording"]
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="check")


@dataclass
class Payload:
    kind: str  # image | pdf | text | sample
    path: Path | None = None
    text: str | None = None
    sample_id: str | None = None


def initial_steps() -> list[dict[str, Any]]:
    return [{"id": s, "status": "pending", "outcome": None} for s in STEPS]


def _set_step(db, check: Check, step: str, status: str, outcome: str | None = None) -> None:
    steps = [dict(s) for s in check.steps]
    for s in steps:
        if s["id"] == step:
            s["status"], s["outcome"] = status, outcome
    check.steps = steps
    db.commit()


def sample_manifest() -> dict[str, dict]:
    path = settings.data_dir / "samples" / "manifest.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def _read(payload: Payload) -> OcrResult:
    if payload.kind == "sample":
        meta = sample_manifest().get(payload.sample_id or "", {})
        text = (settings.data_dir / "samples" / f"{payload.sample_id}.txt").read_text(encoding="utf-8")
        if meta.get("quality") == "blurry":
            return OcrResult("", 0.0, "sample-fixture", "1", 0, "blurry", meta.get("blur_score"))
        return OcrResult(text, 1.0, "sample-fixture", "1", 0, "ok" if text.strip() else "empty")
    if payload.kind == "text":
        text = payload.text or ""
        return OcrResult(text, 1.0, "pasted-text", "1", 0, "ok" if text.strip() else "empty")
    if payload.kind == "pdf" and payload.path:
        return read_pdf(payload.path)
    if payload.path:
        return ocr_image(payload.path)
    return OcrResult("", 0.0, "none", "", 0, "error")


_READ_MISSING = {"blurry": "image_blurry", "unavailable": "ocr_unavailable", "no_text": "pdf_no_text",
                 "empty": "text_unreadable", "error": "text_unreadable"}


def _llm_fill(ex: Extraction, redacted: str, calls: list[dict]) -> None:
    wanted = [k for k in ("agency_name", "licence_number", "fee_bdt") if not ex.get(k)]
    if not wanted or not settings.llm_url:
        return
    found, call = extract_with_llm(redacted)
    if call:
        calls.append(call)
    if "agency_name" in wanted and found.get("agency_name"):
        ex.fields["agency_name"] = Field(found["agency_name"], 0.7, "llm")
    if "licence_number" in wanted and found.get("licence_number"):
        m = LICENCE_RE.search(ascii_digits(found["licence_number"]))
        if m:
            ex.fields["licence_number"] = Field(normalise_licence(m.group(1), m.group(2)), 0.7, "llm")
    if "fee_bdt" in wanted and found.get("fee_amount"):
        ex.fields["fee_bdt"] = Field(found["fee_amount"], 0.65, "llm")


def _keep_or_delete(check: Check, payload: Payload) -> None:
    path = payload.path
    if not path or not path.exists():
        return
    try:
        if check.keep_image and payload.kind == "image":
            dest = settings.uploads_dir / f"{check.id}.jpg"
            img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")  # re-encode: drops metadata
            img.save(dest, "JPEG", quality=82)
            check.image_path = dest.name
        elif check.keep_image and payload.kind == "pdf":
            dest = settings.uploads_dir / f"{check.id}.pdf"
            dest.write_bytes(path.read_bytes())
            check.image_path = dest.name
    finally:
        path.unlink(missing_ok=True)


def run_check(check_id: str, payload: Payload) -> None:
    db = SessionLocal()
    check = db.get(Check, check_id)
    calls: list[dict] = []
    try:
        check.status = "running"
        db.commit()
        countries = all_countries()
        snap = snapshot(db)

        # 1. read
        _set_step(db, check, "read_image", "running")
        ocr = _read(payload)
        calls.append({"kind": "pdf" if ocr.engine == "pypdf" else "ocr", "model": ocr.engine,
                      "version": ocr.engine_version, "latencyMs": ocr.latency_ms, "outcome": ocr.outcome})
        red = redact(nfc(ocr.text))
        read = StepResult("read_image")
        read.card = {"engine": ocr.engine, "engineVersion": ocr.engine_version, "outcome": ocr.outcome,
                     "meanConfidence": round(ocr.mean_confidence, 3), "blurScore": ocr.blur_score,
                     "redactions": {"phones": len(red.phone_hashes), "ids": red.id_numbers, "passports": red.passports}}
        if ocr.outcome != "ok":
            read.need(M.missing(_READ_MISSING.get(ocr.outcome, "text_unreadable")))
        _set_step(db, check, "read_image", "done", read.outcome)

        steps: list[StepResult] = [read]
        ex = Extraction()
        if ocr.outcome == "ok":
            # 2. extract
            _set_step(db, check, "find_agency", "running")
            licence_data = [r.data for r in snap.rows.get("licence_snapshot", [])]
            ex = extract(red.text, countries, licence_data, quality=ocr.mean_confidence)
            _llm_fill(ex, red.text, calls)
            find = StepResult("find_agency")
            find.card = {"fields": ex.to_record()}
            if not (ex.get("agency_name") or ex.get("licence_number")):
                find.outcome = "missing"
            _set_step(db, check, "find_agency", "done", find.outcome)

            # 3-6. deterministic tools
            tools = [
                ("check_licence", lambda: licence_lookup(ex, snap)),
                ("check_cost", lambda: cost_check(ex, snap, countries)),
                ("check_route", lambda: route_check(red.text, snap)),
                ("check_wording", lambda: wording_signal_score(red.text, snap)),
            ]
            for name, fn in tools:
                _set_step(db, check, name, "running")
                result = fn()
                steps.append(result)
                _set_step(db, check, name, "done", result.outcome)
        else:
            for name in STEPS[1:]:
                _set_step(db, check, name, "skipped", "missing")

        verdict = decide(steps)
        signals = [s for st in steps for s in st.signals]
        missing_items = [m for st in steps for m in st.missing]
        notes = [n for st in steps for n in st.notes]
        sources: dict[str, dict] = {}
        for st in steps:
            for s in st.sources:
                sources[s["id"]] = s

        lic = next((st for st in steps if st.step == "check_licence"), None)
        cost_card = next((st.card for st in steps if st.step == "check_cost"), {})
        match = lic.card.get("match") if lic else None

        check.verdict_state = verdict["state"]
        check.agency_id = match["agencyId"] if match else None
        check.country_code = cost_card.get("country")
        check.fee_bdt = cost_card.get("feeBdt")
        check.ceiling_bdt = cost_card.get("ceilingBdt")
        check.overcharge_bdt = cost_card.get("overchargeBdt")
        check.phone_hashes = red.phone_hashes
        check.template_hash = simhash(red.text) if red.text else None
        check.top_signal = signals[0]["code"] if signals else None
        check.completed_at = utcnow()
        created = check.created_at if check.created_at.tzinfo else check.created_at.replace(tzinfo=check.completed_at.tzinfo)
        check.duration_ms = int((check.completed_at - created).total_seconds() * 1000)

        _keep_or_delete(check, payload)
        record = {
            "checkId": check.id,
            "createdAt": created.isoformat(),
            "completedAt": check.completed_at.isoformat(),
            "engine": {"version": ENGINE_VERSION, "decisionTable": verdict["decisionTable"],
                       "extractor": "rules" + ("+llm" if settings.llm_url else "")},
            "demoMode": settings.demo_mode,
            "input": {"kind": check.input_kind, "sampleId": check.sample_id, "locale": check.locale,
                      "text": red.text, "textChars": len(red.text), "imageKept": bool(check.image_path),
                      "redactions": read.card["redactions"]},
            "extracted": ex.to_record(),
            "ruleVersions": snap.versions,
            "steps": [st.to_record() for st in steps],
            "signals": signals, "missing": missing_items, "notes": notes,
            "sources": list(sources.values()),
            "verdict": verdict,
            "modelCalls": calls,
        }
        db.add(EvidenceRecord(check_id=check.id, record=record))
        for c in calls:
            db.add(ModelCall(check_id=check.id, kind=c["kind"], model=c["model"] or "none",
                             version=c["version"] or "", latency_ms=c["latencyMs"], outcome=c["outcome"]))
        check.status = "done"
        db.commit()
    except Exception as exc:  # noqa: BLE001 - a failed check must never leave an image behind
        log.error("check %s failed: %s\n%s", check_id, exc, traceback.format_exc())
        db.rollback()
        check = db.get(Check, check_id)
        if check:
            check.status, check.error = "failed", type(exc).__name__
            db.commit()
        if payload.path:
            payload.path.unlink(missing_ok=True)
    finally:
        db.close()


def submit(check_id: str, payload: Payload, sync: bool = False) -> None:
    if sync:
        run_check(check_id, payload)
    else:
        _pool.submit(run_check, check_id, payload)


def job_label(job_id: str | None) -> dict | None:
    return JOBS[job_id][1] if job_id in JOBS else None
