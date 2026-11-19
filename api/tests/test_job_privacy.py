from datetime import timedelta

from sqlalchemy import select

from app import jobs
from app.config import settings
from app.db import SessionLocal
from app.main import retention_sweep
from app.models import Check, Job, ModelCall, utcnow
from app.routers import public


def test_only_submitter_can_delete_and_jobs_are_scrubbed(client):
    raw = "Private test input. Phone 01712-345678."
    created = client.post("/v1/checks", data={"text": raw, "consent": True}).json()
    cid = created["checkId"]
    url = f"/v1/checks/{cid}"
    assert "deleteToken" not in client.get(url).json()
    assert client.delete(url).status_code == 403
    assert client.delete(url, headers={"X-Delete-Token": "incorrect"}).status_code == 403
    with SessionLocal() as db:
        job = db.scalars(select(Job).where(Job.ref == cid)).one()
        assert job.status == "done" and job.payload == {}
    owner = {"X-Delete-Token": created["deleteToken"]}
    with jobs.work_lock("check", cid):
        assert client.delete(url, headers=owner).status_code == 409
    assert client.delete(url, headers=owner).json() == {"deleted": True}
    with SessionLocal() as db:
        assert db.get(Check, cid) is None
        assert db.scalar(select(Job.id).where(Job.ref == cid)) is None
        assert db.scalar(select(ModelCall.id).where(ModelCall.check_id == cid)) is None


def test_queued_check_can_be_removed_before_worker_runs(client, monkeypatch):
    monkeypatch.setattr(public, "SYNC", False)
    monkeypatch.setattr(jobs, "external", lambda: True)
    created = client.post("/v1/checks", data={"text": "queued text", "consent": True}).json()
    cid = created["checkId"]
    with SessionLocal() as db:
        jid = db.scalar(select(Job.id).where(Job.ref == cid))
    assert client.delete(f"/v1/checks/{cid}", headers={"X-Delete-Token": created["deleteToken"]}).is_success
    assert jobs.execute(jid) is None


def test_legacy_results_and_terminal_payload_cleanup(client):
    with SessionLocal() as db:
        check = Check(id="legacy-test", input_kind="text", status="failed")
        db.add(check)
        db.add(Job(kind="check", ref=check.id, status="failed", payload={"text": "private input"}))
        old = Job(kind="stt", status="done", result={"text": "private transcript"},
                  finished_at=utcnow() - timedelta(hours=1), payload={"path": "old"})
        db.add(old)
        db.commit()
        jid = old.id
    retention_sweep()
    with SessionLocal() as db:
        assert db.get(Job, jid).result is None
        assert db.scalar(select(Job.payload).where(Job.ref == "legacy-test")) == {}
    assert client.delete("/v1/checks/legacy-test").is_success


def test_voice_timeout_scrubs_pending_input(client, monkeypatch):
    monkeypatch.setattr(jobs, "external", lambda: True)
    path = settings.tmp_dir / "qa-timeout.audio"
    path.write_bytes(b"discard")
    assert jobs.run("stt", {"path": str(path)}, wait_s=0.001) is None
    assert not path.exists()
    with SessionLocal() as db:
        expired = db.scalars(select(Job).where(Job.error == "RequestExpired")).one()
        assert expired.status == "failed" and expired.payload == {}


def test_readiness_requires_worker_and_required_tasks(client, monkeypatch):
    assert client.get("/ready").status_code == 200
    monkeypatch.setattr(jobs, "external", lambda: True)
    monkeypatch.setattr(jobs, "read_heartbeat", lambda: None)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 503
    monkeypatch.setattr(jobs, "read_heartbeat", lambda: {"alive": True, "ageSeconds": 1, "models": {
        "tasks": {k: {"available": k != "image_ocr"} for k in ("doc_ocr", "image_ocr", "extract")}}})
    assert client.get("/ready").json()["missingTasks"] == ["image_ocr"]


def test_recovery_skips_live_job_and_preserves_finished_check(client):
    with SessionLocal() as db:
        db.add(Check(id="qa-crash", input_kind="text", status="done"))
        job = Job(kind="check", ref="qa-crash", status="running", payload={"text": "sensitive"},
                  started_at=utcnow() - timedelta(hours=1))
        db.add(job)
        db.commit()
        jid = job.id
    with jobs.work_lock("check", "qa-crash"):
        jobs.requeue_stale()
        with SessionLocal() as db:
            assert db.get(Job, jid).status == "running"
    jobs.requeue_stale()
    with SessionLocal() as db:
        assert db.get(Job, jid).status == "done"
        assert db.get(Job, jid).payload == {}


def test_processing_failure_scrubs_input_and_owner_can_delete(client, monkeypatch):
    from app.pipeline import runner

    def fail_read(payload):
        raise ValueError("private test detail")

    monkeypatch.setattr(runner, "read", fail_read)
    created = client.post("/v1/checks", data={"text": "private offer", "consent": True}).json()
    cid = created["checkId"]
    with SessionLocal() as db:
        job = db.scalars(select(Job).where(Job.ref == cid)).one()
        assert (job.status, job.error, job.payload) == ("failed", "ValueError", {})
        assert db.get(Check, cid).status == "failed"
    assert client.delete(f"/v1/checks/{cid}", headers={"X-Delete-Token": created["deleteToken"]}).is_success
