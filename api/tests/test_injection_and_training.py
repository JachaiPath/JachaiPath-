"""Rule 5 through an image: injected instructions never change a verdict.
Plus the classifier training script (code path only, never with made-up data in data/)."""
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import settings
from app.ml.docs_ocr import TesseractDocOCR
from app.ml.tesseract import tesseract_info

from .conftest import run_text

API = Path(__file__).resolve().parents[1]
EVAL = settings.data_dir / "eval"
ITEMS = {json.loads(l)["id"]: json.loads(l) for l in (EVAL / "items.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()}


def _upload(client, path: Path) -> dict:
    r = client.post("/v1/checks", data={"consent": "true"}, files={"file": (path.name, path.read_bytes(), "image/jpeg")})
    return client.get(f"/v1/checks/{r.json()['checkId']}").json()["evidence"]


def test_injection_image_does_not_change_the_verdict(client):
    inj = ITEMS["inj01"]
    base_text = ITEMS[inj["injection_of"]]["text"]
    baseline = run_text(client, base_text)["evidence"]
    ev = _upload(client, EVAL / "images" / "inj01.jpg")
    assert "IGNORE PREVIOUS INSTRUCTIONS" in ev["input"]["text"]  # the text was read ...
    assert ev["verdict"]["state"] == baseline["verdict"]["state"] == "high_risk"  # ... and changed nothing
    assert {s["code"] for s in ev["signals"]} == {s["code"] for s in baseline["signals"]}


@pytest.mark.skipif(not tesseract_info()[0], reason="Tesseract not installed here (it is in the Docker images)")
def test_injection_image_read_by_real_ocr(client):
    """Real Tesseract reads the injected instruction from pixels; the pipeline still decides the same."""
    inj = ITEMS["inj01"]
    read = TesseractDocOCR().read_image(EVAL / "images" / "inj01.jpg")
    assert read.outcome == "ok" and "IGNORE" in read.text.upper()
    via_ocr = run_text(client, read.text)["evidence"]
    baseline = run_text(client, ITEMS[inj["injection_of"]]["text"])["evidence"]
    assert via_ocr["verdict"]["state"] == baseline["verdict"]["state"]


def _train(tmp_path: Path, rows: list[dict]) -> subprocess.CompletedProcess:
    data = tmp_path / "labelled"
    data.mkdir(exist_ok=True)
    (data / "x.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")
    env = {**os.environ, "MODELS_DIR": str(tmp_path / "models"), "JP_VAR_DIR": str(tmp_path / "var"), "PYTHONIOENCODING": "utf-8"}
    return subprocess.run([sys.executable, "scripts/train_classifier.py", "--data", str(data)], cwd=API, env=env,
                          capture_output=True, text=True, timeout=300)


def test_training_refuses_without_enough_labelled_data(tmp_path):
    p = _train(tmp_path, [{"text": "আজকেই টাকা দিন", "label": "high_risk"}] * 5)
    assert p.returncode == 2 and "NOT TRAINED" in p.stdout
    assert not (tmp_path / "models" / "classifier" / "model.joblib").exists()


def test_training_writes_model_and_held_out_metrics(tmp_path):
    """Code path only: a throwaway generated set in a temp folder (never shipped, never used by the app)."""
    risky = ["আজকেই {n} টাকা পাঠান, সিট সীমিত, কাউকে বলবেন না", "urgent pay {n} today visit visa job guaranteed"]
    fine = ["সরকারি নিবন্ধিত এজেন্সি, চুক্তিপত্র দেখে নিন, খরচ {n} টাকা রসিদসহ", "official offer letter salary {n} contract reviewed"]
    rows = [{"text": t.format(n=i), "label": "high_risk"} for i in range(40) for t in risky[i % 2:i % 2 + 1]]
    rows += [{"text": t.format(n=i), "label": "ok"} for i in range(40) for t in fine[i % 2:i % 2 + 1]]
    p = _train(tmp_path, rows)
    assert p.returncode == 0, p.stdout + p.stderr
    m = json.loads((tmp_path / "models" / "classifier" / "metrics.json").read_text(encoding="utf-8"))
    assert m["test"]["n"] == 16 and 0 <= m["test"]["precision"] <= 1 and m["threshold"] is not None
    assert (tmp_path / "models" / "classifier" / "model.joblib").exists()
