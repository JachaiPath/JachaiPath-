"""The static Space (deploy/static-space) runs the server's rules in the browser. This proves the
bundle reaches the same verdict, signals and missing items as the server pipeline (regex-only,
as in the mock profile) on every evaluation text and sample offer."""
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

from .conftest import run_text

ROOT = Path(__file__).resolve().parents[2]
RUNNER = r'''
import json, sys
sys.path.insert(0, ".")  # the bundle only: -I keeps the server package off the path
from app.browser import check
cases = json.loads(sys.stdin.read())
out = {}
for c in cases:
    r = check(c["text"], 1.0, "test", c.get("blurry", False))
    out[c["id"]] = [r["verdict"]["state"], sorted(s["code"] for s in r["signals"]), sorted(m["code"] for m in r["missing"])]
print("RESULT" + json.dumps(out))
'''


def _codes(ev: dict) -> list:
    return [ev["verdict"]["state"], sorted(s["code"] for s in ev["signals"]), sorted(m["code"] for m in ev["missing"])]


def test_browser_bundle_matches_the_server(client, tmp_path):
    spec = importlib.util.spec_from_file_location("build_static_space", ROOT / "scripts" / "build_static_space.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # type: ignore[union-attr]
    out = mod.build(tmp_path / "site")
    files = json.loads((out / "files.json").read_text(encoding="utf-8"))
    assert all((out / f).exists() for f in files["py"]) and len(files["samples"]) == 4

    items = [json.loads(l) for l in (ROOT / "data" / "eval" / "items.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    cases = [{"id": it["id"], "text": it["text"]} for it in items if it.get("text")]
    cases += [{"id": s["id"], "text": "" if s["quality"] == "blurry" else s["text"], "blurry": s["quality"] == "blurry"}
              for s in files["samples"]]
    env = {**os.environ, "JP_STATIC_DATA": str(out / "py" / "data"), "PYTHONIOENCODING": "utf-8"}
    p = subprocess.run([sys.executable, "-I", "-c", RUNNER], cwd=out / "py", env=env, input=json.dumps(cases),
                       capture_output=True, text=True, timeout=300)
    assert p.returncode == 0, p.stderr[-2000:]
    browser = json.loads(next(l for l in p.stdout.splitlines() if l.startswith("RESULT"))[6:])

    differences = []
    for c in cases:
        if c["id"].startswith("sample-"):
            r = client.post("/v1/checks", data={"sampleId": c["id"], "consent": "true"})
            server = _codes(client.get(f"/v1/checks/{r.json()['checkId']}").json()["evidence"])
        else:
            server = _codes(run_text(client, c["text"])["evidence"])
        if server != browser[c["id"]]:
            differences.append((c["id"], server, browser[c["id"]]))
    assert not differences, differences
    assert len(cases) >= 30
