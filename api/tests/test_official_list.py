"""Outside demo mode the official licence list (data/rules/licence_snapshot.official.json) is used,
never the fictional demo agencies. Its rows are unverified, so a listed active agency is never "Verified"."""
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

API = Path(__file__).resolve().parents[1]
OFFICIAL = API.parent / "data" / "rules" / "licence_snapshot.official.json"

SCRIPT = r'''
import json, sys
from fastapi.testclient import TestClient
from app.main import app
rows = json.load(open(sys.argv[1], encoding="utf-8"))["rows"]
act = next(r for r in rows if r["status"] == "active")
can = next(r for r in rows if r["status"] == "cancelled")
out = {}
with TestClient(app) as c:
    for k, text in {"active": f"{act['name_en']}. Licence {act['licence_number']}. Saudi Arabia. Total cost 1,50,000 taka.",
                    "cancelled": f"{can['name_en']}. Licence {can['licence_number']}. Saudi Arabia. Total cost 1,20,000 taka.",
                    "demo": "Alpha Demo Recruiting. Licence RL-D0142. Saudi Arabia. Total cost 1,50,000 taka."}.items():
        cid = c.post("/v1/checks", data={"text": text, "consent": "true"}).json()["checkId"]
        ev = c.get(f"/v1/checks/{cid}").json()["evidence"]
        out[k] = [ev["verdict"]["state"], [s["code"] for s in ev["signals"]], [m["code"] for m in ev["missing"]]]
print("RESULT" + json.dumps(out))
'''


@pytest.mark.skipif(not OFFICIAL.exists(), reason="official list not imported (scripts/import_licence_list.py)")
def test_real_mode_uses_the_official_list(tmp_path):
    env = {**os.environ, "JP_DEMO_MODE": "0", "JP_SECRET_KEY": "test-only-key", "JP_SYNC_CHECKS": "1",
           "MODEL_PROFILE": "mock", "JP_VAR_DIR": str(tmp_path), "PYTHONIOENCODING": "utf-8"}
    p = subprocess.run([sys.executable, "-c", SCRIPT, str(OFFICIAL)], cwd=API, env=env, capture_output=True,
                       text=True, timeout=300)
    assert p.returncode == 0, p.stderr[-2000:]
    out = json.loads(next(l for l in p.stdout.splitlines() if l.startswith("RESULT"))[6:])
    assert out["active"][0] == "could_not_verify" and "licence_source_unverified" in out["active"][2]
    assert out["cancelled"][0] == "high_risk" and "licence_not_active" in out["cancelled"][1]
    assert "licence_not_found" in out["demo"][1]  # fictional agencies are not loaded outside demo mode
