"""Background jobs: one row per check (and per STT / TTS request).

JP_WORKER_MODE=external (docker-compose): the API only inserts a row; the
`worker` service claims it (PostgreSQL SELECT ... FOR UPDATE SKIP LOCKED),
runs it and stores the result. A job survives an API restart, and a job
left "running" by a crashed worker is re-queued once (then failed).

JP_WORKER_MODE=inline (tests, local dev): the same handlers run in a thread
pool inside the API process.
"""
from __future__ import annotations

import json
import logging
import os
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from typing import Any, Callable

from sqlalchemy import select, update

from .config import settings
from .db import SessionLocal
from .models import Check, Job, ModelCall, utcnow

log = logging.getLogger("jachaipath.jobs")
HANDLERS: dict[str, Callable[[Job], Any]] = {}
STALE_AFTER = timedelta(minutes=10)
MAX_ATTEMPTS = 2
HEARTBEAT = "worker-heartbeat.json"
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="job")


def handler(kind: str):
    def wrap(fn):
        HANDLERS[kind] = fn
        return fn
    return wrap


def external() -> bool:
    return settings.worker_mode == "external"


# ---------------------------------------------------------------- API side
def enqueue(kind: str, payload: dict[str, Any], ref: str | None = None) -> int:
    db = SessionLocal()
    try:
        job = Job(kind=kind, ref=ref, payload=payload, status="queued")
        db.add(job)
        db.commit()
        return job.id
    finally:
        db.close()


def wait(job_id: int, timeout_s: float) -> Job | None:
    deadline = time.monotonic() + timeout_s
    while True:
        db = SessionLocal()
        try:
            job = db.get(Job, job_id)
            if job and job.status in ("done", "failed"):
                return job
        finally:
            db.close()
        if time.monotonic() > deadline:
            return None
        time.sleep(0.25)


def run(kind: str, payload: dict[str, Any], ref: str | None = None, *, sync: bool = False,
        wait_s: float | None = None) -> Job | None:
    """Queue a job (external mode) or run it here (inline). With `wait_s`, block for the result.
    `sync=True` forces inline + synchronous (tests)."""
    if external() and not sync:
        jid = enqueue(kind, payload, ref)
        return wait(jid, wait_s) if wait_s else None
    jid = enqueue(kind, payload, ref)
    if sync or wait_s:
        return execute(jid)
    _pool.submit(execute, jid)
    return None


# ---------------------------------------------------------------- worker side
def claim(worker_id: str) -> int | None:
    db = SessionLocal()
    try:
        if db.bind.dialect.name == "postgresql":
            job = db.scalars(select(Job).where(Job.status == "queued").order_by(Job.id)
                             .with_for_update(skip_locked=True).limit(1)).first()
            if not job:
                db.rollback()
                return None
            job.status, job.worker, job.started_at = "running", worker_id, utcnow()
            job.attempts += 1
            db.commit()
            return job.id
        jid = db.scalar(select(Job.id).where(Job.status == "queued").order_by(Job.id).limit(1))
        if jid is None:
            return None
        res = db.execute(update(Job).where(Job.id == jid, Job.status == "queued")
                         .values(status="running", worker=worker_id, started_at=utcnow(), attempts=Job.attempts + 1))
        db.commit()
        return jid if res.rowcount == 1 else None
    finally:
        db.close()


def execute(job_id: int) -> Job | None:
    """Run one job by id (marks it running if it is still queued). Never raises."""
    db = SessionLocal()
    try:
        job = db.get(Job, job_id)
        if job is None:
            return None
        if job.status == "queued":
            job.status, job.started_at, job.attempts = "running", utcnow(), job.attempts + 1
            job.worker = job.worker or f"inline:{os.getpid()}"
            db.commit()
        fn = HANDLERS.get(job.kind)
        try:
            if fn is None:
                raise RuntimeError(f"no handler for job kind {job.kind!r}")
            result = fn(job)
            job.status, job.result = "done", result
        except Exception as exc:  # noqa: BLE001 - a job failure is recorded, never fatal
            log.exception("job %s (%s) failed", job.id, job.kind)
            job.status, job.error = "failed", f"{type(exc).__name__}: {exc}"[:300]
        job.finished_at = utcnow()
        db.commit()
        return job
    finally:
        db.close()


def requeue_stale() -> int:
    """Jobs left 'running' by a worker that died: queue again once, then fail."""
    db = SessionLocal()
    n = 0
    try:
        cutoff = utcnow() - STALE_AFTER
        for job in db.scalars(select(Job).where(Job.status == "running", Job.started_at < cutoff)):
            if job.attempts < MAX_ATTEMPTS:
                job.status, job.worker = "queued", None
            else:
                job.status, job.error, job.finished_at = "failed", "worker stopped during the job", utcnow()
                if job.kind == "check" and job.ref:
                    check = db.get(Check, job.ref)
                    if check and check.status != "done":
                        check.status, check.error = "failed", "WorkerStopped"
            n += 1
        db.commit()
    finally:
        db.close()
    return n


def write_heartbeat(worker_id: str, models: dict[str, Any]) -> None:
    path = settings.var_dir / HEARTBEAT
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps({"at": time.time(), "worker": worker_id, "models": models}), encoding="utf-8")
    tmp.replace(path)


def read_heartbeat(max_age_s: float = 60) -> dict[str, Any] | None:
    path = settings.var_dir / HEARTBEAT
    try:
        hb = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    hb["ageSeconds"] = round(time.time() - float(hb.get("at", 0)), 1)
    hb["alive"] = hb["ageSeconds"] <= max_age_s
    return hb


def worker_id() -> str:
    return f"{socket.gethostname()}:{os.getpid()}"


def store_calls(calls: list[dict[str, Any]], check_id: str | None = None) -> None:
    db = SessionLocal()
    try:
        for c in calls:
            db.add(ModelCall(check_id=check_id, kind=c["kind"], model=(c["model"] or "none")[:96],
                             version=(c.get("version") or "")[:64], profile=c.get("profile", settings.model_profile),
                             latency_ms=int(c.get("latencyMs", 0)), outcome=str(c.get("outcome", ""))[:32]))
        db.commit()
    finally:
        db.close()


# ---------------------------------------------------------------- handlers
@handler("check")
def _check(job: Job) -> dict[str, Any]:
    from .pipeline.reading import Payload
    from .pipeline.runner import run_check

    p = dict(job.payload or {})
    run_check(job.ref or "", Payload(p.get("kind", "text"), Path(p["path"]) if p.get("path") else None,
                                     p.get("text"), p.get("sample_id")))
    return {"checkId": job.ref}


@handler("stt")
def _stt(job: Job) -> dict[str, Any]:
    from .ml import registry

    path = Path(job.payload["path"])
    try:
        t = registry.stt().transcribe(path, job.payload.get("language", "bn"))
    finally:
        path.unlink(missing_ok=True)  # the recording is never kept
    store_calls([t.call.to_record()])
    return {"text": t.text, "confidence": t.confidence, "outcome": t.call.outcome, "model": t.call.model}


@handler("tts")
def _tts(job: Job) -> dict[str, Any]:
    from .ml import registry

    clips = registry.tts().clips([(s, l) for s, l in job.payload["sentences"]])
    store_calls([c.call.to_record() for c in clips if c.call.outcome not in ("cache_hit",)])
    return {"made": sum(1 for c in clips if c.path), "missing": [c.text for c in clips if c.path is None]}
