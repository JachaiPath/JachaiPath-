"""Regressions for the issues listed in issue.md: spoofed addresses, published demo staff,
spreadsheet formulas in exports, guessable appeal references and unchecked public inputs."""
import csv
import dataclasses
import io

import pytest
from starlette.requests import Request

from app import config, security
from app.csvutil import safe_cell
from app.db import SessionLocal
from app.models import User
from app.seed import DEMO_USERS, seed_all

from .conftest import login, run_text


def _request(xff: str | None, peer: str = "172.18.0.4") -> Request:
    headers = [(b"x-forwarded-for", xff.encode())] if xff else []
    return Request({"type": "http", "headers": headers, "client": (peer, 1234)})


def test_client_ip_ignores_addresses_written_by_the_client(monkeypatch):
    monkeypatch.setattr(security, "settings", dataclasses.replace(security.settings, trust_proxy=True))
    assert security.client_ip(_request("6.6.6.6, 203.0.113.9")) == "203.0.113.9"
    assert security.client_ip(_request(None)) == "172.18.0.4"
    monkeypatch.setattr(security, "settings", dataclasses.replace(security.settings, trust_proxy=False))
    assert security.client_ip(_request("6.6.6.6")) == "172.18.0.4"


def test_demo_staff_are_refused_on_https(monkeypatch):
    monkeypatch.setenv("JP_COOKIE_SECURE", "1")
    monkeypatch.delenv("JP_DEMO_STAFF", raising=False)
    assert config._demo_staff(True) is False  # off by default on HTTPS
    monkeypatch.setenv("JP_DEMO_STAFF", "1")
    with pytest.raises(RuntimeError):
        config._demo_staff(True)
    monkeypatch.setenv("JP_COOKIE_SECURE", "0")
    monkeypatch.delenv("JP_DEMO_STAFF")
    assert config._demo_staff(True) is True and config._demo_staff(False) is False


def test_published_demo_accounts_are_disabled_when_demo_staff_is_off(client, monkeypatch):
    from app import seed

    monkeypatch.setattr(seed, "settings", dataclasses.replace(seed.settings, demo_staff=False))
    emails = {email for email, *_ in DEMO_USERS}
    db = SessionLocal()
    try:
        seed_all(db)
        assert not any(u.active for u in db.query(User).filter(User.email.in_(emails)))
    finally:
        for u in db.query(User).filter(User.email.in_(emails)):
            u.active = True
        db.commit()
        db.close()


@pytest.mark.parametrize("value", ["=HYPERLINK(\"x\")", "+1", "-1+2", "@SUM(A1)", "\tx"])
def test_formula_cells_are_neutralised(value):
    assert safe_cell(value) == "'" + value
    assert safe_cell("officer@demo.test") == "officer@demo.test" and safe_cell(5) == 5


def test_audit_export_does_not_carry_formulas(client):
    client.cookies.clear()
    client.post("/v1/staff/auth/login", json={"email": "=cmd|' /C calc'!A0", "password": "x"})
    login(client, "super_admin")
    body = client.get("/v1/admin/audit/export.csv").text
    emails = [row[2] for row in csv.reader(io.StringIO(body))]
    assert "'=cmd|' /c calc'!a0" in emails  # login lowercases the email
    assert not any(e.startswith("=") for e in emails)
    assert client.get("/v1/admin/audit", params={"from": "not-a-date"}).status_code == 422
    client.cookies.clear()


def test_appeal_reference_is_long_and_does_not_lead_to_evidence(client):
    check = run_text(client, "Saudi Arabia driver job, licence RL-D0142")
    code = client.post("/v1/appeals", json={"checkId": check["id"], "reason": "misread"}).json()["referenceCode"]
    assert len(code) == len("AP-") + 10
    assert client.get(f"/v1/appeals/{code}").json()["checkId"] is None


def test_complaint_channel_must_be_known(client):
    check = run_text(client, "Saudi Arabia driver job, licence RL-D0142")
    url = f"/v1/checks/{check['id']}/complaint-events"
    assert client.post(url, json={"channel": "copy"}).status_code == 201
    assert client.post(url, json={"channel": "anything"}).status_code == 422


def test_rate_limits_live_in_the_database_and_are_swept(client):
    import time

    from fastapi import HTTPException
    from sqlalchemy import select

    from app import ratelimit
    from app.models import RateLimit

    ratelimit.reset()
    for _ in range(3):
        ratelimit.hit("unit:key", 3, 60)
    for _ in range(2):  # refused hits are taken back, so retrying does not extend the block
        with pytest.raises(HTTPException) as e:
            ratelimit.hit("unit:key", 3, 60)
        assert e.value.status_code == 429 and int(e.value.headers["Retry-After"]) >= 1
    ratelimit.hit("unit:other", 3, 60)  # keys are independent
    with SessionLocal() as db:  # any process sees the same counts
        counts = {r.key: r.count for r in db.scalars(select(RateLimit))}
    assert counts == {"unit:key": 3, "unit:other": 1}
    assert ratelimit.sweep(now=time.time() + 3 * ratelimit.MAX_WINDOW_S) == 2
    ratelimit.reset()


def _image_check(client, monkeypatch, during_read):
    """Upload an image check (keep image on) and call `during_read(check_id)` while the pipeline
    is reading it, i.e. while a model would be running."""
    from app.pipeline import runner

    from .conftest import png_bytes

    real_read = runner.read

    def read(payload):
        during_read(payload.path.stem)  # the upload is stored as <check id>.img
        return real_read(payload)

    monkeypatch.setattr(runner, "read", read)
    r = client.post("/v1/checks", data={"consent": "true", "keepImage": "true"},
                    files={"file": ("offer.png", png_bytes(ocr_text="RL-D0142 Saudi Arabia driver"), "image/png")})
    assert r.status_code == 202, r.text
    return r.json()


def test_check_lock_is_free_while_models_run(client, monkeypatch):
    from filelock import Timeout

    from app import jobs

    seen = {}

    def during_read(cid):
        with jobs.work_lock("check", cid, timeout=0):  # deletion and audio are not blocked
            seen["check_lock_free"] = True
        with SessionLocal() as db:
            jid = db.scalar(select(Job.id).where(Job.ref == cid))
        with pytest.raises(Timeout):  # but stale recovery still sees a live job
            jobs.work_lock("run", jid, timeout=0).acquire()

    from sqlalchemy import select

    from app.models import Job

    created = _image_check(client, monkeypatch, during_read)
    assert seen == {"check_lock_free": True}
    assert client.get(f"/v1/checks/{created['checkId']}").json()["status"] == "done"


def test_check_deleted_while_running_leaves_nothing_behind(client, monkeypatch):
    from sqlalchemy import select

    from app.config import settings
    from app.models import Check, EvidenceRecord, Job, ModelCall
    from app.routers import public

    def during_read(cid):
        # What the worker's "delete my data" does, while the pipeline is mid-run.
        with SessionLocal() as db:
            token = db.get(Check, cid).delete_token_hash
        assert token
        with SessionLocal() as db:
            for model in (EvidenceRecord, ModelCall):
                db.execute(model.__table__.delete().where(model.check_id == cid))
            db.execute(Job.__table__.delete().where(Job.ref == cid))
            db.execute(Check.__table__.delete().where(Check.id == cid))
            db.commit()

    created = _image_check(client, monkeypatch, during_read)
    cid = created["checkId"]
    assert public  # the endpoint itself is covered in test_job_privacy
    with SessionLocal() as db:
        assert db.get(Check, cid) is None
        assert db.get(EvidenceRecord, cid) is None
        assert db.scalar(select(ModelCall.id).where(ModelCall.check_id == cid)) is None
        assert db.scalar(select(Job.id).where(Job.ref == cid)) is None
    assert not list(settings.uploads_dir.glob(f"{cid}.*"))  # the kept image was not saved
    assert not list(settings.tmp_dir.glob(f"{cid}.*"))
