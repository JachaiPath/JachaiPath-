"""JachaiPath API (FastAPI).

Run:  uvicorn app.main:app --reload --port 8000     (from the api/ folder)
Docs: http://localhost:8000/docs
"""
from __future__ import annotations

import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import String, cast, select, text, update

from .config import settings
from .db import SessionLocal, engine, migrate
from .models import Job, Check, OtpChallenge, Setting, StaffSession, utcnow
from . import jobs, ratelimit
from .ml import registry
from .ml.tesseract import tesseract_info
from .routers import admin, public, staff, staff_auth
from .seed import seed_all

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("jachaipath")


def retention_sweep() -> dict[str, int]:
    """Delete kept images past the retention period; purge dead sessions and codes."""
    db = SessionLocal()
    removed = 0
    try:
        setting = db.get(Setting, "retention_days")
        days = int(setting.value) if setting else settings.retention_days
        cutoff = utcnow() - timedelta(days=days)
        for c in db.scalars(select(Check).where(Check.image_path.is_not(None), Check.created_at < cutoff)):
            (settings.uploads_dir / c.image_path).unlink(missing_ok=True)
            c.image_path = None
            removed += 1
        now = utcnow()
        for s in db.scalars(select(StaffSession).where(StaffSession.expires_at < now - timedelta(days=7))):
            db.delete(s)
        for o in db.scalars(select(OtpChallenge).where(OtpChallenge.expires_at < now - timedelta(days=1))):
            db.delete(o)
        # Scrub historical payloads and abandoned speech responses. Leave a
        # short handoff window for the API waiting on another process.
        terminal = Job.status.in_(("done", "failed"))
        old_speech = (Job.kind == "stt", Job.finished_at < now - timedelta(minutes=5))
        db.execute(update(Job).where(terminal, *old_speech,
                                     cast(Job.result, String) != "null").values(result=None))
        # Includes terminal records written by the older worker.
        db.execute(update(Job).where(terminal, cast(Job.payload, String) != "{}")
                   .values(payload={}, error=None))
        active_paths = {p.get("path") for p in db.scalars(select(Job.payload).where(
            Job.status.in_(("queued", "running")))) if p}
        db.commit()
        ratelimit.sweep()
        # stray temp files (a crash mid-check) never outlive an hour
        for f in settings.tmp_dir.glob("*"):
            if str(f) not in active_paths and f.exists() and time.time() - f.stat().st_mtime > 3600:
                f.unlink(missing_ok=True)
    finally:
        db.close()
    return {"imagesRemoved": removed}


def _retention_loop(stop: threading.Event) -> None:
    while not stop.wait(3600):
        try:
            retention_sweep()
        except Exception:  # noqa: BLE001
            log.exception("retention sweep failed")


@asynccontextmanager
async def lifespan(_: FastAPI):
    migrate()
    db = SessionLocal()
    try:
        seed_all(db)
    finally:
        db.close()
    retention_sweep()
    stop = threading.Event()
    threading.Thread(target=_retention_loop, args=(stop,), daemon=True).start()
    if not jobs.external() and os.environ.get("JP_PRELOAD") == "1":
        # single-container deployments (inline jobs): load the resident models in the background
        threading.Thread(target=registry.preload, daemon=True).start()
    cmd, version, langs = tesseract_info()
    log.info("JachaiPath API ready (demo=%s, profile=%s, tesseract=%s %s)", settings.demo_mode,
             settings.model_profile, bool(cmd), "+".join(l for l in langs if l in {"ben", "eng"}))
    yield
    stop.set()


app = FastAPI(title="JachaiPath API", version="0.1.0", lifespan=lifespan)

if settings.cors_origins:
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if not request.url.path.startswith(("/docs", "/openapi.json", "/redoc")):
        response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    if request.url.path.startswith(("/v1/staff", "/v1/admin", "/v1/checks")):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health")
def health() -> dict:
    cmd, version, langs = tesseract_info()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        db_ok = False
    worker = None
    if jobs.external():  # models live in the worker: show what it reports
        hb = jobs.read_heartbeat()
        worker = {"mode": "external", "alive": bool(hb and hb["alive"]), "lastSeenSeconds": hb and hb["ageSeconds"],
                  "id": hb and hb.get("worker")}
        tasks = (hb or {}).get("models", {}).get("tasks") or {t: {"task": t, "available": False, "loaded": False,
                                                                 "reason": "worker not running"} for t in registry.FACTORIES}
    else:
        worker = {"mode": "inline", "alive": True}
        tasks = registry.health()["tasks"]
    with SessionLocal() as db:
        oldest = db.scalar(select(Job.created_at).where(Job.status == "queued").order_by(Job.id).limit(1)) if db_ok else None
    now = utcnow()
    queue_age = int((now - (oldest if oldest.tzinfo else oldest.replace(tzinfo=now.tzinfo))).total_seconds()) if oldest else 0
    return {"oldestQueuedSeconds": max(0, queue_age), "status": "ok" if db_ok else "degraded", "db": db_ok, "demoMode": settings.demo_mode,
            "profile": settings.model_profile,
            "ocr": {"available": bool(tasks["doc_ocr"].get("available")), "version": version, "bangla": "ben" in langs},
            "llm": {"enabled": settings.model_profile != "mock", "model": tasks["extract"].get("model"),
                    "reachable": bool(tasks["extract"].get("available"))},
            "worker": worker, "models": tasks}


@app.get("/ready")
def ready() -> JSONResponse:
    health_info = health()
    required = ("doc_ocr", "image_ocr", "extract")
    missing = [name for name in required if not health_info["models"].get(name, {}).get("available")]
    alive = health_info["worker"]["alive"]
    available = health_info["db"] and alive and not missing
    return JSONResponse({"ready": available, "db": health_info["db"], "workerAlive": alive,
                         "missingTasks": missing}, status_code=200 if available else 503)


app.include_router(public.router)
app.include_router(staff_auth.router)
app.include_router(staff.router)
app.include_router(admin.router)
