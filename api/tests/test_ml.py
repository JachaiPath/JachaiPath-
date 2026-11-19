"""Model layer: interfaces, profiles, validation + retry, grounding, regex pre-pass."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import settings
from app.countries import all_countries
from app.ml import registry
from app.ml.extractor import FIELDS, LlamaCppExtractor
from app.pipeline.extract import JOBS, Extraction, extract, merge_llm
from app.privacy import redact

from .conftest import png_bytes

API = Path(__file__).resolve().parents[1]
MODEL_LIBS = ("pytesseract", "faster_whisper", "easyocr", "sentence_transformers", "sklearn", "joblib",
              "parler_tts", "ctranslate2", "torch", "llamacpp")


def test_only_the_ml_package_touches_model_libraries():
    bad = []
    for py in (API / "app").rglob("*.py"):
        if "ml" in py.relative_to(API / "app").parts[:1]:
            continue
        src = py.read_text(encoding="utf-8")
        for lib in MODEL_LIBS:
            if re.search(rf"^\s*(from|import)\s+[\w.]*\b{lib}\b", src, re.M):
                bad.append(f"{py.name}: {lib}")
    assert not bad, bad


def test_mock_profile_uses_mock_adapters_and_health_lists_every_task(client):
    assert settings.model_profile == "mock"
    for task in registry.FACTORIES:
        assert registry.get(task).task == task
    h = client.get("/health").json()
    assert h["profile"] == "mock"
    assert set(h["models"]) == {"doc_ocr", "image_ocr", "extract", "stt", "tts", "embed", "classify"}
    for info in h["models"].values():
        assert {"implementation", "model", "available", "loaded", "profile"} <= set(info)


@pytest.mark.parametrize("profile", ["gpu", "cpu", "mock"])
def test_app_starts_in_every_profile_without_models(profile, tmp_path):
    """No model files, no llama.cpp server, no GPU: the app must still start and answer /health."""
    code = ("from fastapi.testclient import TestClient\nfrom app.main import app\n"
            "with TestClient(app) as c:\n    h = c.get('/health').json()\n"
            "    import json; print(json.dumps({'p': h['profile'], 'n': len(h['models'])}))")
    env = {**os.environ, "MODEL_PROFILE": profile, "JP_VAR_DIR": str(tmp_path), "MODELS_DIR": str(tmp_path / "m"),
           "LLM_URL": "http://127.0.0.1:9", "PYTHONIOENCODING": "utf-8"}
    out = subprocess.run([sys.executable, "-c", code], cwd=API, env=env, capture_output=True, text=True, timeout=180)
    assert out.returncode == 0, out.stderr[-2000:]
    assert json.loads(out.stdout.strip().splitlines()[-1]) == {"p": profile, "n": 7}


class FakeLlm(LlamaCppExtractor):
    def __init__(self, replies):
        super().__init__()
        self.replies, self.asked = list(replies), 0

    def available(self):
        return True, ""

    def _ask(self, messages, schema):
        self.asked += 1
        return self.replies.pop(0)


def _full(**kw):
    return json.dumps({**{f: None for f in FIELDS}, **kw})


def test_extractor_valid_first_time():
    llm = FakeLlm([_full(agency_name="Padma Overseas", fee_bdt=450000)])
    r = llm.extract("text", ["SA"], list(JOBS))
    assert r.fields == {"agency_name": "Padma Overseas", "fee_bdt": 450000} and r.attempts == 1
    assert r.call.outcome == "ok" and r.call.profile == "mock"


def test_extractor_retries_once_then_marks_invalid_fields_unknown():
    bad = _full(agency_name="Padma Overseas", country="XX", fee_bdt=-5)
    llm = FakeLlm(["not json", bad])
    r = llm.extract("text", ["SA"], list(JOBS))
    assert llm.asked == 2  # one retry, no more
    assert r.fields == {"agency_name": "Padma Overseas"}
    assert {"country", "fee_bdt"} <= set(r.unknown)
    assert r.call.outcome == "partial_after_retry"


def test_extractor_unreachable_server_leaves_everything_unknown():
    r = LlamaCppExtractor().extract("text", ["SA"], list(JOBS))  # nothing listens on LLM_URL in tests
    assert r.fields == {} and r.call.outcome == "unavailable"


def test_llm_values_must_appear_in_the_text():
    countries = all_countries()
    text = "Padma Overseas Ltd. Job in Saudi Arabia. Total 4,50,000 taka."
    ex = Extraction()
    rep = merge_llm(ex, {"agency_name": "Meghna Recruiting", "fee_bdt": 900000, "country": "SA"}, text, countries)
    assert rep["agency_name"] == "not_in_text" and rep["fee_bdt"] == "not_in_text"
    assert rep["country"] == "accepted" and ex.get("country").value == "SA"


def test_llm_never_overrides_a_pattern_match():
    countries = all_countries()
    text = "Licence RL-D0142. Saudi Arabia. খরচ ৪,৫০,০০০ টাকা"
    ex = extract(text, countries, [])
    rep = merge_llm(ex, {"licence_number": "RL-D0142", "fee_bdt": 450000}, text, countries)
    assert ex.get("licence_number").method == "pattern" and rep["licence_number"] == "agrees_with_pattern"
    assert ex.get("fee_bdt").value == 450000


@pytest.mark.parametrize("text,field,value", [
    ("আরএল নং: RL-১২৩৪", "licence_number", "RL-1234"),
    ("লাইসেন্স নং ০৯৮৭", "licence_number", "RL-0987"),
    ("RL D-0142", "licence_number", "RL-D0142"),
    ("সৌদি আরব। মোট খরচ ৪,৫০,০০০ টাকা", "fee_bdt", 450000),
    ("Saudi Arabia. Total cost Tk 3,20,000", "fee_bdt", 320000),
    ("Malaysia. Salary 1,500 ringgit", "salary", {"amount": 1500, "currency": "MYR"}),
])
def test_regex_prepass(text, field, value):
    ex = extract(text, all_countries(), [])
    assert ex.get(field) is not None, ex.to_record()
    assert ex.get(field).value == value


def test_phones_are_found_by_regex_with_bangla_digits_and_never_kept():
    r = redact("WhatsApp ০১৭১২-৩৪৫৬৭৮, call +8801812345678")
    assert len(r.phone_hashes) == 2 and r.phone_tails == ["78", "78"]
    assert "৩৪৫৬৭৮" not in r.text and "1812345678" not in r.text


def test_image_upload_goes_through_ocr_interface_to_a_verdict(client):
    text = "Padma Overseas Ltd\nRL-D0142\nSaudi Arabia electrician\nTotal cost 9,50,000 taka\nvisit visa"
    r = client.post("/v1/checks", data={"consent": "true"},
                    files={"file": ("ad.png", png_bytes("ad", ocr_text=text), "image/png")})
    d = client.get(f"/v1/checks/{r.json()['checkId']}").json()
    ev = d["evidence"]
    assert d["status"] == "done" and ev["verdict"]["state"] == "high_risk"
    assert ev["steps"][0]["card"]["route"] in ("document", "ad_image")
    kinds = [c["kind"] for c in ev["modelCalls"]]
    assert "doc_ocr" in kinds and "embed" in kinds
