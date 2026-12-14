"""Background jobs: one row per check (and per STT / TTS request).

JP_WORKER_MODE=external (docker-compose): the API only inserts a row; the
`worker` service claims it (PostgreSQL SELECT ... FOR UPDATE SKIP LOCKED),
runs it and stores the result. A job survives an API restart, and a job
left "running" by a crashed worker is re-queued once (then failed).

JP_WORKER_MODE=inline (tests, local dev): the same handlers run in a thread
pool inside the API process.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from typing import Any, Callable

from filelock import FileLock, Timeout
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


def work_lock(kind: str, key: str | int, timeout: float = -1) -> FileLock:
    # Bounded lock files on the same shared volume as the job inputs. The OS
    # releases a lock if its owner dies, including during a long model call.
    # 65,536 slots: two unrelated checks rarely share one (they used to share 4,096).
    slot = hashlib.sha256(str(key).encode()).hexdigest()[:4]
    return FileLock(settings.var_dir / f"{kind}-{slot}.lock", timeout=timeout)


def _recording_cleanup(job: Job) -> None:
    path = (job.payload or {}).get("path")
    if path and job.kind == "stt":
        Path(path).unlink(missing_ok=True)


def handler(kind: str):
    def wrap(fn):
        HANDLERS[kind] = fn
        return fn
    return wrap


def external() -> bool:
    return settings.worker_mode == "external"


# ---------------------------------------------------------------- API side
def enqueue(kind: str, payload: dict[str, Any], ref: str | None = None) -> int:
    with SessionLocal() as db:
        job = Job(kind=kind, ref=ref, payload=payload, status="queued")
        db.add(job)
        db.commit()
        return job.id


def wait(job_id: int, timeout_s: float) -> Job | None:
    deadline = time.monotonic() + timeout_s
    while True:
        db = SessionLocal()
        try:
            job = db.get(Job, job_id)
            if job and job.status in ("done", "failed"):
                db.expunge(job)
                if job.kind == "stt":
                    db.execute(update(Job).where(Job.id == job.id).values(result=None))
                    db.commit()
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
    if kind == "stt" and wait_s:
        payload = {**payload, "deadline": time.time() + wait_s}
    jid = enqueue(kind, payload, ref)
    return dispatch(jid, kind, payload, sync=sync, wait_s=wait_s)


def dispatch(jid: int, kind: str, payload: dict, *, sync: bool = False, wait_s: float | None = None):
    if external() and not sync:
        result = wait(jid, wait_s) if wait_s else None
        if kind == "stt" and wait_s and result is None:
            with SessionLocal() as db:
                # Atomic cancellation competes with the worker's queue claim.
                cancelled = db.execute(update(Job).where(Job.id == jid, Job.status == "queued").values(
                    status="failed", payload={}, error="RequestExpired", finished_at=utcnow())).rowcount
                db.commit()
                if cancelled:
                    Path(payload["path"]).unlink(missing_ok=True)
        return result
    if sync or wait_s:
        return execute(jid, inline_result=True)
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


def execute(job_id: int, *, inline_result: bool = False) -> Job | None:
    """Run one job. Two locks:
    - `run` (per job) is held for the whole run. Stale recovery uses it to tell a live job from
      one whose worker died.
    - the job's own lock (per check, for check jobs) is held only to claim and to finish the
      job, never during model inference, so deletion and audio for that check are not blocked.
      A check deleted mid-run is noticed by the pipeline, which then saves nothing."""
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        if job is None:
            return None
        kind, key = job.kind, job.ref or job.id
        with work_lock("run", job_id):
            with work_lock(kind, key):
                # Deletion, stale recovery or another executor may have won first.
                db.rollback()
                job = db.get(Job, job_id, populate_existing=True)
                if job is None or job.status in ("done", "failed"):
                    return job
                if job.status == "queued":
                    job.status, job.started_at, job.attempts = "running", utcnow(), job.attempts + 1
                    job.worker = f"inline:{os.getpid()}"
                    db.commit()
            deadline = (job.payload or {}).get("deadline")
            result, error = None, None
            try:
                if deadline and time.time() >= deadline:
                    raise TimeoutError("request expired")
                result = HANDLERS[kind](job)
            except Exception as exc:  # never persist input from exception messages
                log.error("job %s (%s) failed: %s", job_id, kind, type(exc).__name__)
                error = type(exc).__name__
            finally:
                _recording_cleanup(job)
            with work_lock(kind, key):
                db.rollback()
                job = db.get(Job, job_id, populate_existing=True)
                if job is None:  # deleted with its check while it ran
                    return None
                if error:
                    job.status, job.error = "failed", error
                else:
                    job.status = "done"
                    if not inline_result and (not deadline or time.time() < deadline):
                        job.result = result
                job.payload = {}
                job.finished_at = utcnow()
                db.commit()
                db.expunge(job)
            if inline_result:
                job.result = result
            return job


def requeue_stale() -> int:
    cutoff = utcnow() - STALE_AFTER
    n = 0
    with SessionLocal() as db:
        stale = list(db.execute(select(Job.id, Job.kind, Job.ref).where(
            Job.status == "running", Job.started_at < cutoff)))
        db.rollback()
        for jid, kind, ref in stale:
            try:
                with work_lock("run", jid, timeout=0), work_lock(kind, ref or jid, timeout=0):
                    job = db.scalar(select(Job).where(Job.id == jid, Job.status == "running",
                                                      Job.started_at < cutoff).with_for_update())
                    if not job:
                        db.rollback()
                        continue
                    check = db.get(Check, ref) if kind == "check" and ref else None
                    if check and check.status == "done":
                        job.status, job.finished_at, job.payload = "done", utcnow(), {}
                    elif job.attempts < MAX_ATTEMPTS and kind != "stt":
                        job.status, job.worker = "queued", None
                    else:
                        _recording_cleanup(job)
                        job.status, job.error, job.finished_at = "failed", "WorkerStopped", utcnow()
                        job.payload = {}
                        if check:
                            check.status, check.error = "failed", "WorkerStopped"
                    db.commit()
                    n += 1
            except Timeout:
                continue  # A live worker is still handling this job.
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
