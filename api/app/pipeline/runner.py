"""Runs one check: read -> extract -> licence -> cost -> route -> wording -> verdict.

Each step's status is committed as it finishes so the worker's screen can
tick it off. The full evidence record is saved at the end. The uploaded
image is deleted in every case unless the worker asked to keep it.
"""
from __future__ import annotations

import json
import logging
import time
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps
from sqlalchemy.orm.exc import StaleDataError

from ..config import settings
from ..countries import all_countries
from ..db import SessionLocal
from ..models import Check, EvidenceRecord, ModelCall, utcnow
from ..privacy import redact
from ..rules_store import snapshot
from . import messages as M
from ..ml import registry
from ..ml.classifier import unavailable_score
from .extract import JOBS, Extraction, add_contact_phone, extract, merge_llm
from .fingerprint import simhash
from .reading import Payload, read, sample_manifest, second_read  # noqa: F401  (Payload, sample_manifest re-exported)
from .text import nfc
from .tools import StepResult, cost_check, licence_lookup, route_check, wording_signal_score
from .verdict import decide

log = logging.getLogger("jachaipath.pipeline")
ENGINE_VERSION = "0.2.0"
KEY_FIELDS = ("licence_number", "country", "fee_bdt")  # a document read missing any of these gets a second read
STEPS = ["read_image", "find_agency", "check_licence", "check_cost", "check_route", "check_wording"]


class CheckDeleted(Exception):
    """The worker deleted the check while it was being processed."""


def _exists(check_id: str) -> bool:
    with SessionLocal() as probe:  # a fresh connection sees the latest committed state
        return probe.get(Check, check_id) is not None


def _discard(check_id: str, payload: Payload) -> None:
    if payload.path:
        payload.path.unlink(missing_ok=True)
    for suffix in (".jpg", ".pdf"):
        (settings.uploads_dir / f"{check_id}{suffix}").unlink(missing_ok=True)


def initial_steps() -> list[dict[str, Any]]:
    return [{"id": s, "status": "pending", "outcome": None} for s in STEPS]


def _set_step(db, check: Check, step: str, status: str, outcome: str | None = None) -> None:
    steps = [dict(s) for s in check.steps]
    for s in steps:
        if s["id"] == step:
            s["status"], s["outcome"] = status, outcome
    check.steps = steps
    db.commit()


_READ_MISSING = {"blurry": "image_blurry", "unavailable": "ocr_unavailable", "no_text": "pdf_no_text",
                 "empty": "text_unreadable", "error": "text_unreadable"}


def _llm_fill(ex: Extraction, redacted: str, countries: dict, quality: float, calls: list) -> dict:
    """Regex ran first; the language model is asked only if a key field is still missing."""
    wanted = [k for k in ("agency_name", "licence_number", "fee_bdt", "country") if not ex.get(k)]
    if not wanted:
        return {"asked": False, "reason": "patterns found every key field"}
    res = registry.extractor().extract(redacted, sorted(countries), sorted(JOBS))
    if res.call:
        calls.append(res.call.to_record())
    report = merge_llm(ex, res.fields, redacted, countries, quality)
    return {"asked": True, "model": res.call.model if res.call else None, "outcome": res.call.outcome if res.call else None,
            "attempts": res.attempts, "unknownAfterRetry": res.unknown, "fields": report}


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
        if check is None or check.status == "done":
            return
        check.status = "running"
        db.commit()
        countries = all_countries()
        snap = snapshot(db)

        # 1. read
        _set_step(db, check, "read_image", "running")
        reading = read(payload)
        calls.extend(c.to_record() for c in reading.calls)
        if reading.route == "document" and reading.result.outcome == "ok":
            licence_rows = [r.data for r in snap.rows.get("licence_snapshot", [])]

            def missing_keys(res) -> int:
                e = extract(redact(nfc(res.text)).text, countries, licence_rows, quality=res.mean_confidence)
                return sum(1 for k in KEY_FIELDS if not e.get(k))

            gap = missing_keys(reading.result)
            if gap:
                other = second_read(payload, reading.result)
                if other:
                    calls.extend(c.to_record() for c in other.calls)
                    if other.result.outcome == "ok" and missing_keys(other.result) < gap:
                        reading = other
        ocr = reading.result
        red = redact(nfc(ocr.text))
        read_step = StepResult("read_image")
        read_step.card = {"engine": ocr.engine, "engineVersion": ocr.engine_version, "outcome": ocr.outcome, "route": reading.route,
                     "meanConfidence": round(ocr.mean_confidence, 3), "blurScore": ocr.blur_score,
                     "redactions": {"phones": len(red.phone_hashes), "ids": red.id_numbers, "passports": red.passports}}
        if ocr.outcome != "ok":
            read_step.need(M.missing(_READ_MISSING.get(ocr.outcome, "text_unreadable")))
        _set_step(db, check, "read_image", "done", read_step.outcome)

        steps: list[StepResult] = [read_step]
        ex = Extraction()
        llm_report: dict = {"asked": False, "reason": "nothing was read"}
        clf = None
        if ocr.outcome == "ok":
            # 2. extract
            _set_step(db, check, "find_agency", "running")
            licence_data = [r.data for r in snap.rows.get("licence_snapshot", [])]
            ex = extract(red.text, countries, licence_data, quality=ocr.mean_confidence)
            add_contact_phone(ex, red.phone_tails, red.phone_hashes)
            llm_report = _llm_fill(ex, red.text, countries, ocr.mean_confidence, calls)
            find = StepResult("find_agency")
            find.card = {"fields": ex.to_record(), "llm": llm_report}
            if not (ex.get("agency_name") or ex.get("licence_number")):
                find.outcome = "missing"
            _set_step(db, check, "find_agency", "done", find.outcome)

            clf_adapter = registry.classifier()
            clf = clf_adapter.score(red.text) if clf_adapter.available()[0] else unavailable_score()
            if clf.probability is not None:
                calls.append(clf.call.to_record())

            # 3-6. deterministic tools
            tools = [
                ("check_licence", lambda: licence_lookup(ex, snap)),
                ("check_cost", lambda: cost_check(ex, snap, countries)),
                ("check_route", lambda: route_check(red.text, snap)),
                ("check_wording", lambda: wording_signal_score(red.text, snap, clf)),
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
        if red.text.strip():
            try:
                vecs, ecall = registry.embedder().embed([red.text])
                calls.append(ecall.to_record())
                if vecs:
                    check.embedding, check.embedding_model = vecs[0], registry.embedder().model_id
            except Exception as exc:  # noqa: BLE001 - linking is optional; never fail a check over it
                log.warning("embedding failed for %s: %s", check_id, exc)
        check.top_signal = signals[0]["code"] if signals else None
        check.completed_at = utcnow()
        created = check.created_at if check.created_at.tzinfo else check.created_at.replace(tzinfo=check.completed_at.tzinfo)
        check.duration_ms = int((check.completed_at - created).total_seconds() * 1000)

        from ..jobs import work_lock

        # Saving is done under the check's lock (deletion takes it too), and only if the check
        # still exists: a check deleted during processing leaves no evidence and no image.
        with work_lock("check", check_id):
            if not _exists(check_id):
                raise CheckDeleted
            _save(db, check, payload, created, verdict, llm_report, red, read_step, ex, snap, steps,
                  signals, missing_items, notes, sources, calls)
    except (CheckDeleted, StaleDataError):
        log.info("check %s was deleted while it ran; results discarded", check_id)
        db.rollback()
        _discard(check_id, payload)
    except Exception as exc:  # noqa: BLE001 - a failed check must never leave an image behind
        log.error("check %s failed: %s", check_id, type(exc).__name__)
        db.rollback()
        _discard(check_id, payload)
        check = db.get(Check, check_id)
        if check:
            check.status, check.error = "failed", type(exc).__name__
            db.commit()
        raise
    finally:
        db.close()


def _save(db, check: Check, payload: Payload, created, verdict, llm_report, red, read_step, ex, snap, steps,
          signals, missing_items, notes, sources, calls) -> None:
    _keep_or_delete(check, payload)
    record = {
        "checkId": check.id,
        "createdAt": created.isoformat(),
        "completedAt": check.completed_at.isoformat(),
        "engine": {"version": ENGINE_VERSION, "decisionTable": verdict["decisionTable"],
                   "modelProfile": settings.model_profile,
                   "extractor": "rules+llm" if llm_report.get("asked") else "rules"},
        "demoMode": settings.demo_mode,
        "input": {"kind": check.input_kind, "sampleId": check.sample_id, "locale": check.locale,
                  "text": red.text, "textChars": len(red.text), "imageKept": bool(check.image_path),
                  "redactions": read_step.card["redactions"]},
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
        db.add(ModelCall(check_id=check.id, kind=c["kind"], model=(c["model"] or "none")[:96],
                         version=(c["version"] or "")[:64], profile=c.get("profile", settings.model_profile),
                         latency_ms=c["latencyMs"], outcome=c["outcome"][:32]))
    check.status = "done"
    db.commit()


def submit(db, check_id: str, payload: Payload, sync: bool = False) -> None:
    """Queue the check as a job (the worker runs it), or run it here in inline mode."""
    from .. import jobs

    from ..models import Job

    data = {"kind": payload.kind, "path": str(payload.path) if payload.path else None,
            "text": payload.text, "sample_id": payload.sample_id}
    job = Job(kind="check", ref=check_id, payload=data, status="queued")
    db.add(job)
    try:
        db.commit()  # Publish the check and the claimable job together.
    except Exception:
        if payload.path:
            payload.path.unlink(missing_ok=True)
        raise
    jobs.dispatch(job.id, "check", data, sync=sync)


def job_label(job_id: str | None) -> dict | None:
    return JOBS[job_id][1] if job_id in JOBS else None
