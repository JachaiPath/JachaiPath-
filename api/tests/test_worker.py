"""External worker mode: the API only queues; a worker claims and runs the job."""
import json
import os
import subprocess
import sys
from pathlib import Path

API = Path(__file__).resolve().parents[1]

SCRIPT = r'''
import json
from datetime import timedelta
from fastapi.testclient import TestClient
from app.main import app
from app import jobs
from app.db import SessionLocal
from app.models import Job, Check, utcnow

out = {}
with TestClient(app) as c:
    cid = c.post("/v1/checks", data={"sampleId": "sample-sa-electrician", "consent": "true"}).json()["checkId"]
    out["before"] = c.get(f"/v1/checks/{cid}").json()["status"]
    out["health_worker"] = c.get("/health").json()["worker"]
    jid = jobs.claim("test-worker")
    out["claimed_again"] = jobs.claim("other-worker")  # nothing else queued
    job = jobs.execute(jid)
    out["job"] = job.status
    d = c.get(f"/v1/checks/{cid}").json()
    out["after"], out["verdict"] = d["status"], d["evidence"]["verdict"]["state"]
    out["steps"] = [s["status"] for s in d["steps"]]
    # a job left running by a dead worker is re-queued once, then failed
    db = SessionLocal()
    j = Job(kind="check", ref="nope", payload={}, status="running", attempts=1, started_at=utcnow() - timedelta(hours=1))
    db.add(j); db.commit(); sid = j.id; db.close()
    jobs.requeue_stale()
    db = SessionLocal(); out["stale1"] = db.get(Job, sid).status
    x = db.get(Job, sid); x.status, x.attempts, x.started_at = "running", 2, utcnow() - timedelta(hours=1); db.commit(); db.close()
    jobs.requeue_stale()
    db = SessionLocal(); out["stale2"] = db.get(Job, sid).status; db.close()
print("RESULT" + json.dumps(out))
'''


def test_external_worker_mode(tmp_path):
    env = {**os.environ, "JP_WORKER_MODE": "external", "JP_SYNC_CHECKS": "0", "MODEL_PROFILE": "mock",
           "JP_VAR_DIR": str(tmp_path), "MODELS_DIR": str(tmp_path / "m"), "PYTHONIOENCODING": "utf-8"}
    p = subprocess.run([sys.executable, "-c", SCRIPT], cwd=API, env=env, capture_output=True, text=True, timeout=180)
    assert p.returncode == 0, p.stderr[-2000:]
    out = json.loads(next(l for l in p.stdout.splitlines() if l.startswith("RESULT"))[6:])
    assert out["before"] == "queued"  # the API did not run it
    assert out["health_worker"]["mode"] == "external" and out["health_worker"]["alive"] is False
    assert out["claimed_again"] is None
    assert out["job"] == "done" and out["after"] == "done" and out["verdict"] in ("high_risk", "could_not_verify", "verified")
    assert set(out["steps"]) == {"done"}
    assert out["stale1"] == "queued" and out["stale2"] == "failed"
