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
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from filelock import Timeout
from starlette.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from .. import audit, jobs, passport, ratelimit
from ..config import settings
from ..db import get_db
from ..models import Appeal, Check, Complaint, EvidenceRecord, Job, ModelCall, RevokedCredential
from ..privacy import redact
from ..rules_store import current_rows, source_ref
from ..security import client_ip, keyed_hash, sha256
from ..pipeline import coach as coach_match
from ..pipeline import complaint as complaint_builder
from ..pipeline import speech
from ..pipeline.runner import Payload, initial_steps, sample_manifest, submit

router = APIRouter(prefix="/v1", tags=["public"])
SYNC = os.environ.get("JP_SYNC_CHECKS") == "1"
APPEAL_REASONS = {"wrong_agency", "wrong_amount", "misread", "other"}
COMPLAINT_CHANNELS = {"copy", "share", "download", "phone", "web", "email"}  # what the web app logs
APPEAL_CODE_LEN = 10  # 32**10 codes: a reference cannot be guessed


LOCK_WAIT_S = 5  # a public request never waits longer than this for a check that is being processed
# Requests that wait for the worker (speech-to-text, voice) hold a server thread each; cap them so a
# burst cannot use up the thread pool that every other request needs.
_SPEECH_WAITS = threading.BoundedSemaphore(int(os.environ.get("JP_MAX_SPEECH_WAITS", "8")))


@contextmanager
def _check_lock(check_id: str, timeout: float = LOCK_WAIT_S) -> Iterator[None]:
    try:
        with jobs.work_lock("check", check_id, timeout=timeout):
            yield
    except Timeout:
        raise HTTPException(409, detail="check_busy", headers={"Retry-After": "2"}) from None


@contextmanager
def _speech_slot() -> Iterator[None]:
    if not _SPEECH_WAITS.acquire(blocking=False):
        raise HTTPException(503, detail="speech_busy", headers={"Retry-After": "5"})
    try:
        yield
    finally:
        _SPEECH_WAITS.release()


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
    data = None
    if file is not None:
        data = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    # Image checks, file writes and database work are blocking: keep them off the event loop.
    return await run_in_threadpool(_create_check, request, data, text, sample_id, keep_image, locale, consent, db)


def _create_check(request: Request, data: bytes | None, text: str | None, sample_id: str | None, keep_image: bool,
                  locale: str, consent: bool, db: Session) -> dict[str, str]:
    if not consent:
        raise HTTPException(400, detail="consent_required")
    given = [x for x in (data is not None or None, (text or "").strip() or None, sample_id) if x]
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
        assert data is not None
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

    token = secrets.token_urlsafe(32)
    db.add(Check(id=check_id, delete_token_hash=sha256(token), status="queued", input_kind=kind, sample_id=sample_id,
                 locale="en" if locale == "en" else "bn", steps=initial_steps(), keep_image=bool(keep_image),
                 demo=settings.demo_mode))
    submit(db, check_id, payload, sync=SYNC)
    return {"checkId": check_id, "deleteToken": token}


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
                           "requiresDeleteToken": bool(check.delete_token_hash), "inputKind": check.input_kind, "sampleId": check.sample_id, "error": check.error,
                           "appealStatus": check.appeal_status}
    if check.status == "done":
        ev = db.get(EvidenceRecord, check.id)
        out["evidence"] = ev.record if ev else None
        out["completedAt"] = check.completed_at.isoformat() if check.completed_at else None
    return out


@router.delete("/checks/{check_id}")
def delete_my_data(check_id: str, request: Request, db: Session = Depends(get_db)) -> dict[str, bool]:
    """Delete my data: the check, its evidence, any kept image and its appeals."""
    try:
        with jobs.work_lock("check", check_id, timeout=2):
            check = _check_or_404(db, check_id)
            token = request.headers.get("x-delete-token", "")
            if check.delete_token_hash and not secrets.compare_digest(check.delete_token_hash, sha256(token)):
                raise HTTPException(403, detail="delete_token_required")
            for model in (Appeal, Complaint, EvidenceRecord, ModelCall):
                db.execute(delete(model).where(model.check_id == check_id))
            db.execute(delete(Job).where(Job.kind == "check", Job.ref == check_id))
            for directory, extensions in ((settings.tmp_dir, ("img", "pdf")),
                                          (settings.uploads_dir, ("jpg", "pdf"))):
                for ext in extensions:
                    (directory / f"{check_id}.{ext}").unlink(missing_ok=True)
            speech.delete_check_audio(check_id)
            db.delete(check)
            # audit.record commits the removal and audit entry together.
            audit.record(db, None, "privacy.delete_my_data", "check", actor_email="worker")
    except Timeout:
        raise HTTPException(409, detail="check_busy", headers={"Retry-After": "2"}) from None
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


# ---------------------------------------------------------------- audio
AUDIO_WAIT_S = 120  # gpu: missing clips are synthesised by the worker (cached afterwards)


def _synthesise_missing(result: dict[str, Any]) -> bool:
    """gpu only: the worker has the TTS model, so ask it for the missing clips (cached afterwards)."""
    if "missing" not in result or settings.model_profile != "gpu":
        return False
    with _speech_slot():
        jobs.run("tts", {"sentences": [[t, l] for t, l in result["missingPairs"]]}, wait_s=AUDIO_WAIT_S)
    return True


def _audio_response(result: dict[str, Any], build) -> Any:
    if _synthesise_missing(result):
        result = build()
    return _serve_audio(result)


def _serve_audio(result: dict[str, Any]) -> Any:
    if "path" in result:
        path = result["path"]
        return FileResponse(path, media_type="audio/mpeg" if path.suffix == ".mp3" else "audio/wav",
                            headers={"Cache-Control": "private, max-age=3600"})
    return JSONResponse(status_code=409, content={
        "detail": "audio_clip_missing", "message": result["message"], "missingClips": len(result["missing"]),
        "tts": result.get("tts")})


def _with_pairs(result: dict[str, Any], lang: str) -> dict[str, Any]:
    if "missing" in result:
        result["missingPairs"] = [(t, lang) for t in result["missing"]]
    return result


@router.get("/checks/{check_id}/audio", response_model=None)
def check_audio(check_id: str, lang: str = "bn", db: Session = Depends(get_db)):
    """The verdict read aloud (fixed sentences from cached clips). All or nothing: if any clip is
    missing, 409 with a clear message, never audio that leaves a warning out."""
    lang = "en" if lang == "en" else "bn"

    def build() -> dict[str, Any]:
        check = _check_or_404(db, check_id)
        ev = db.get(EvidenceRecord, check.id)
        if check.status != "done" or not ev:
            raise HTTPException(409, detail="check_not_finished")
        return _with_pairs(speech.check_audio(check.id, ev.record, lang), lang)

    def serve(result: dict[str, Any]) -> Any:
        response = _serve_audio(result)
        if isinstance(response, FileResponse):
            # Read the clip while deletion is excluded. FileResponse would open it later.
            return Response(Path(response.path).read_bytes(), media_type=response.media_type)
        return response

    with _check_lock(check_id):
        first = build()
        if "missing" not in first or settings.model_profile != "gpu":
            return serve(first)
    # Voice synthesis can take minutes: never hold the check's lock (which deletion needs) meanwhile.
    _synthesise_missing(first)
    db.expire_all()  # the check may have been deleted while we waited
    with _check_lock(check_id):
        return serve(build())


class ComplaintEvent(BaseModel):
    channel: str = Field(max_length=32)


@router.post("/checks/{check_id}/complaint-events", status_code=201)
def complaint_event(check_id: str, body: ComplaintEvent, request: Request,
                    db: Session = Depends(get_db)) -> dict[str, bool]:
    if body.channel not in COMPLAINT_CHANNELS:
        raise HTTPException(422, detail="unknown_channel")
    _, ip = _keys(request)
    ratelimit.hit("complaint:ip:" + ip, 120, 3600)  # these counts feed the officer dashboard
    with _check_lock(check_id):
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
    with _check_lock(body.check_id):
        check = _check_or_404(db, body.check_id)
        code = "AP-" + "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(APPEAL_CODE_LEN))
        db.add(Appeal(reference_code=code, check_id=check.id, reason=body.reason,
                      message=redact(body.message).text, status="open", demo=check.demo))
        check.appeal_status = "open"
        db.commit()
        return {"referenceCode": code}


@router.get("/appeals/{code}")
def appeal_status(code: str, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    _, ip = _keys(request)
    ratelimit.hit("appeal-lookup:ip:" + ip, 60, 3600)
    a = db.scalar(select(Appeal).where(Appeal.reference_code == code.strip().upper()))
    if not a:
        raise HTTPException(404, detail="not_found")
    return {"referenceCode": a.reference_code, "status": a.status, "createdAt": a.created_at.isoformat(),
            "decidedAt": a.decided_at.isoformat() if a.decided_at else None, "decisionNote": a.decision_note,
            # The reference is not proof of owning the check, so it must not lead to its evidence.
            "checkId": None}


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


def _question(trade_id: str, qid: str) -> dict[str, Any]:
    t = _trades().get(trade_id)
    q = next((q for q in (t or {}).get("questions", []) if q["id"] == qid), None)
    if not q:
        raise HTTPException(404, detail="not_found")
    return q


@router.get("/coach/trades/{trade_id}/questions/{qid}/audio", response_model=None)
def question_audio(trade_id: str, qid: str, lang: str = "bn"):
    q = _question(trade_id, qid)
    lang = "en" if lang == "en" else "bn"
    lines = speech.question_sentences(q, lang)
    build = lambda: _with_pairs(speech.sentences_audio(lines, lang, f"{trade_id}-{qid}-{lang}"), lang)  # noqa: E731
    return _audio_response(build(), build)


AUDIO_MAGIC = (b"RIFF", b"OggS", b"ID3", bytes([0xFF, 0xFB]), bytes([0xFF, 0xF3]), bytes([0xFF, 0xF2]),
               bytes([0x1A, 0x45, 0xDF, 0xA3]), b"fLaC")  # wav, ogg/opus, mp3, webm/mkv, flac
STT_WAIT_S = 90
MAX_ANSWER_AUDIO_MB = 5


def _looks_like_audio(data: bytes) -> bool:
    from ..ml.mockdata import AUDIO_PREFIX

    return (data.startswith(AUDIO_MAGIC) or data[4:8] == b"ftyp"
            or (settings.model_profile == "mock" and data.startswith(AUDIO_PREFIX)))


@router.post("/coach/trades/{trade_id}/questions/{qid}/answer")
async def answer_question(trade_id: str, qid: str, request: Request, choice: int | None = Form(None),
                          file: UploadFile | None = File(None), lang: str = Form("bn")) -> dict[str, Any]:
    """Score one practice answer: a tapped option (`choice`) or a spoken answer (`file`, any common
    audio format). Spoken answers go through speech-to-text, then plain-code matching. The
    recording is deleted right after it is transcribed."""
    q = _question(trade_id, qid)
    lang = "en" if lang == "en" else "bn"
    options = [o[lang] for o in q["options"]]
    out: dict[str, Any] = {"questionId": qid, "answer": q["answer"], "explain": q.get("explain"),
                           "transcript": None, "stt": None, "matchedBy": "choice"}
    if (choice is None) == (file is None):
        raise HTTPException(400, detail="send_exactly_one_of_choice_file")
    if choice is not None:
        if not 0 <= choice < len(options):
            raise HTTPException(422, detail="choice_out_of_range")
        chosen = choice
    else:
        _, ip = _keys(request)
        ratelimit.hit("stt:ip:" + ip, 60, 3600)
        data = await file.read(MAX_ANSWER_AUDIO_MB * 1024 * 1024 + 1)  # type: ignore[union-attr]
        if len(data) > MAX_ANSWER_AUDIO_MB * 1024 * 1024:
            raise HTTPException(413, detail="file_too_large")
        if not _looks_like_audio(data):
            raise HTTPException(415, detail="unsupported_audio")
        path = settings.tmp_dir / f"stt-{secrets.token_urlsafe(9)}.audio"
        path.write_bytes(data)
        try:
            with _speech_slot():
                job = await run_in_threadpool(jobs.run, "stt", {"path": str(path), "language": lang},
                                              wait_s=STT_WAIT_S)
        except HTTPException:
            path.unlink(missing_ok=True)
            raise
        res = (job.result or {}) if job and job.status == "done" else {}
        if res.get("outcome") not in ("ok", "empty"):
            raise HTTPException(503, detail="speech_unavailable")
        chosen, scores, how = coach_match.match(res.get("text", ""), options)
        out.update({"transcript": res.get("text", ""), "matchedBy": how, "scores": scores,
                    "stt": {"model": res.get("model"), "confidence": res.get("confidence"), "outcome": res.get("outcome")}})
    out["chosen"] = chosen
    out["understood"] = chosen is not None
    out["correct"] = None if chosen is None else chosen == q["answer"]
    return out


# ---------------------------------------------------------------- passport
@router.post("/passport/demo-credential")
def demo_credential(request: Request) -> dict[str, Any]:
    if not settings.demo_mode:
        raise HTTPException(404, detail="demo_disabled")
    _, ip = _keys(request)
    ratelimit.hit("vc:ip:" + ip, 30, 3600)
    return passport.issue_demo()


@router.get("/passport/jwks")
def jwks() -> dict[str, Any]:
    return {"keys": [passport.public_jwk()]}


class VerifyIn(BaseModel):
    presentation: str = Field(max_length=20000)


class _RevokedLookup:
    """Looks up only the presented credential's id instead of loading the whole revocation list."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def __contains__(self, jti: object) -> bool:
        return isinstance(jti, str) and self.db.get(RevokedCredential, jti) is not None


@router.post("/passport/verify")
def verify_credential(body: VerifyIn, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    _, ip = _keys(request)
    ratelimit.hit("vc-verify:ip:" + ip, 120, 3600)
    return passport.verify(body.presentation, _RevokedLookup(db))  # type: ignore[arg-type]
