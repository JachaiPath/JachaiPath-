"""Public (worker) endpoints. No account, no identity stored.

Anonymous requests are rate-limited per device (X-Device-Id header, a random
value the app keeps on the phone) and per network address; both are only
held as keyed hashes in memory.
"""
from __future__ import annotations

import io
import json
import os
import secrets
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit, passport, ratelimit
from ..config import settings
from ..db import get_db
from ..models import Appeal, Check, Complaint, EvidenceRecord, RevokedCredential
from ..privacy import redact
from ..rules_store import current_rows, source_ref
from ..security import client_ip, keyed_hash
from ..pipeline import complaint as complaint_builder
from ..pipeline.runner import Payload, initial_steps, sample_manifest, submit

router = APIRouter(prefix="/v1", tags=["public"])
SYNC = os.environ.get("JP_SYNC_CHECKS") == "1"
APPEAL_REASONS = {"wrong_agency", "wrong_amount", "misread", "other"}


def _keys(request: Request) -> tuple[str, str]:
    device = request.headers.get("x-device-id", "")[:64] or "none"
    return keyed_hash("dev:" + device), keyed_hash("ip:" + client_ip(request))


def _limit_checks(request: Request) -> None:
    dev, ip = _keys(request)
    ratelimit.hit("check:dev:" + dev, settings.rate_checks_per_device_hour, 3600)
    ratelimit.hit("check:ip:" + ip, settings.rate_checks_per_ip_hour, 3600)


@router.get("/samples")
def samples() -> list[dict[str, Any]]:
    return [{"id": k, "quality": v.get("quality", "ok")} for k, v in sample_manifest().items()]


@router.post("/checks", status_code=202)
async def create_check(
    request: Request,
    file: UploadFile | None = File(None),
    text: str | None = Form(None),
    sample_id: str | None = Form(None, alias="sampleId"),
    keep_image: bool = Form(False, alias="keepImage"),
    locale: str = Form("bn"),
    consent: bool = Form(False),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if not consent:
        raise HTTPException(400, detail="consent_required")
    given = [x for x in (file, (text or "").strip() or None, sample_id) if x]
    if len(given) != 1:
        raise HTTPException(400, detail="send_exactly_one_of_file_text_sample")
    _limit_checks(request)

    check_id = secrets.token_urlsafe(9)
    payload: Payload
    if sample_id:
        if sample_id not in sample_manifest():
            raise HTTPException(404, detail="unknown_sample")
        payload, kind = Payload("sample", sample_id=sample_id), "sample"
    elif text:
        if len(text) > 8000:
            raise HTTPException(413, detail="text_too_long")
        payload, kind = Payload("text", text=text), "text"
    else:
        assert file is not None
        data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
        if len(data) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, detail="file_too_large")
        if data[:5] == b"%PDF-":
            kind, ext = "pdf", "pdf"
        else:
            try:
                Image.open(io.BytesIO(data)).verify()
            except Exception:  # noqa: BLE001
                raise HTTPException(415, detail="unsupported_file") from None
            kind, ext = "image", "img"
        path = settings.tmp_dir / f"{check_id}.{ext}"
        path.write_bytes(data)
        payload = Payload(kind, path=path)

    db.add(Check(id=check_id, status="queued", input_kind=kind, sample_id=sample_id,
                 locale="en" if locale == "en" else "bn", steps=initial_steps(), keep_image=bool(keep_image),
                 demo=settings.demo_mode))
    db.commit()
    submit(check_id, payload, sync=SYNC)
    return {"checkId": check_id}


def _check_or_404(db: Session, check_id: str) -> Check:
    check = db.get(Check, check_id)
    if not check or check.seeded:
        raise HTTPException(404, detail="not_found")
    return check


@router.get("/checks/{check_id}")
def get_check(check_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    check = _check_or_404(db, check_id)
    out: dict[str, Any] = {"id": check.id, "status": check.status, "steps": check.steps,
                           "createdAt": check.created_at.isoformat(), "demo": check.demo,
                           "inputKind": check.input_kind, "sampleId": check.sample_id, "error": check.error,
                           "appealStatus": check.appeal_status}
    if check.status == "done":
        ev = db.get(EvidenceRecord, check.id)
        out["evidence"] = ev.record if ev else None
        out["completedAt"] = check.completed_at.isoformat() if check.completed_at else None
    return out


@router.delete("/checks/{check_id}")
def delete_my_data(check_id: str, request: Request, db: Session = Depends(get_db)) -> dict[str, bool]:
    """Delete my data: the check, its evidence, any kept image and its appeals."""
    check = _check_or_404(db, check_id)
    if check.image_path:
        (settings.uploads_dir / check.image_path).unlink(missing_ok=True)
    for a in db.scalars(select(Appeal).where(Appeal.check_id == check_id)):
        db.delete(a)
    for c in db.scalars(select(Complaint).where(Complaint.check_id == check_id)):
        db.delete(c)
    ev = db.get(EvidenceRecord, check_id)
    if ev:
        db.delete(ev)
        db.flush()
    db.delete(check)
    db.commit()
    audit.record(db, None, "privacy.delete_my_data", "check", check_id, request=request, actor_email="worker")
    return {"deleted": True}


@router.get("/checks/{check_id}/complaint")
def complaint(check_id: str, lang: str = "bn", db: Session = Depends(get_db)) -> dict[str, Any]:
    check = _check_or_404(db, check_id)
    ev = db.get(EvidenceRecord, check.id)
    if check.status != "done" or not ev:
        raise HTTPException(409, detail="check_not_finished")
    channels = [{"key": r.row_key, "kind": r.data.get("kind"), "value": r.data.get("value"),
                 "name": r.data.get("name"), "source": source_ref(r)} for r in current_rows(db, "complaint_channels")]
    return complaint_builder.build(ev.record, "en" if lang == "en" else "bn", channels)


class ComplaintEvent(BaseModel):
    channel: str = Field(max_length=32)


@router.post("/checks/{check_id}/complaint-events", status_code=201)
def complaint_event(check_id: str, body: ComplaintEvent, db: Session = Depends(get_db)) -> dict[str, bool]:
    _check_or_404(db, check_id)
    db.add(Complaint(check_id=check_id, channel=body.channel))
    db.commit()
    return {"recorded": True}


class AppealIn(BaseModel):
    check_id: str = Field(alias="checkId", max_length=32)
    reason: str
    message: str = Field("", max_length=2000)


@router.post("/appeals", status_code=201)
def create_appeal(body: AppealIn, request: Request, db: Session = Depends(get_db)) -> dict[str, str]:
    _, ip = _keys(request)
    ratelimit.hit("appeal:ip:" + ip, settings.rate_appeals_per_ip_hour, 3600)
    if body.reason not in APPEAL_REASONS:
        raise HTTPException(422, detail="unknown_reason")
    check = _check_or_404(db, body.check_id)
    code = "AP-" + "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
    db.add(Appeal(reference_code=code, check_id=check.id, reason=body.reason,
                  message=redact(body.message).text, status="open", demo=check.demo))
    check.appeal_status = "open"
    db.commit()
    return {"referenceCode": code}


@router.get("/appeals/{code}")
def appeal_status(code: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    a = db.scalar(select(Appeal).where(Appeal.reference_code == code.strip().upper()))
    if not a:
        raise HTTPException(404, detail="not_found")
    return {"referenceCode": a.reference_code, "status": a.status, "createdAt": a.created_at.isoformat(),
            "decidedAt": a.decided_at.isoformat() if a.decided_at else None, "decisionNote": a.decision_note,
            "checkId": a.check_id}


# ---------------------------------------------------------------- coach
def _trades() -> dict[str, dict]:
    out = {}
    for path in sorted((settings.data_dir / "coach").glob("*.json")):
        d = json.loads(path.read_text(encoding="utf-8"))
        out[d["id"]] = d
    return out


@router.get("/coach/trades")
def trades() -> list[dict[str, Any]]:
    return [{"id": t["id"], "name": t["name"], "test": t["test"], "disclaimer": t["disclaimer"],
             "questionCount": len(t["questions"]), "demo": t.get("demo", False)} for t in _trades().values()]


@router.get("/coach/trades/{trade_id}")
def trade(trade_id: str) -> dict[str, Any]:
    t = _trades().get(trade_id)
    if not t:
        raise HTTPException(404, detail="not_found")
    return t


# ---------------------------------------------------------------- passport
@router.post("/passport/demo-credential")
def demo_credential(request: Request) -> dict[str, Any]:
    _, ip = _keys(request)
    ratelimit.hit("vc:ip:" + ip, 30, 3600)
    return passport.issue_demo()


@router.get("/passport/jwks")
def jwks() -> dict[str, Any]:
    return {"keys": [passport.public_jwk()]}


class VerifyIn(BaseModel):
    presentation: str = Field(max_length=20000)


@router.post("/passport/verify")
def verify_credential(body: VerifyIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    revoked = set(db.scalars(select(RevokedCredential.jti)))
    return passport.verify(body.presentation, revoked)
