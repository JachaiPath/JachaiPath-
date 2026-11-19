"""JachaiPath API (FastAPI).

Run:  uvicorn app.main:app --reload --port 8000     (from the api/ folder)
Docs: http://localhost:8000/docs
"""
from __future__ import annotations

import logging
import threading
import time
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from .config import settings
from .db import SessionLocal, engine, migrate
from .models import Check, OtpChallenge, Setting, StaffSession, utcnow
from . import jobs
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
        db.commit()
        # stray temp files (a crash mid-check) never outlive an hour
        for f in settings.tmp_dir.glob("*"):
            if time.time() - f.stat().st_mtime > 3600:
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
    return {"status": "ok" if db_ok else "degraded", "db": db_ok, "demoMode": settings.demo_mode,
            "profile": settings.model_profile,
            "ocr": {"available": bool(tasks["doc_ocr"].get("available")), "version": version, "bangla": "ben" in langs},
            "llm": {"enabled": settings.model_profile != "mock", "model": tasks["extract"].get("model"),
                    "reachable": bool(tasks["extract"].get("available"))},
            "worker": worker, "models": tasks}


app.include_router(public.router)
app.include_router(staff_auth.router)
app.include_router(staff.router)
app.include_router(admin.router)
