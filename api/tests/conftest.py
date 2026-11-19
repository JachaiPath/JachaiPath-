"""Test setup: a throwaway data folder and database, checks run synchronously."""
import io
import os
import shutil
import tempfile

_TMP = tempfile.mkdtemp(prefix="jachaipath-test-")
os.environ.update({
    "JP_VAR_DIR": _TMP,
    "JP_SYNC_CHECKS": "1",
    "JP_DEMO_MODE": "1",
    "JP_RATE_CHECKS_DEVICE": "1000",
    "JP_RATE_CHECKS_IP": "1000",
    "JP_RATE_LOGIN_IP": "1000",
    "JP_RATE_APPEALS_IP": "1000",
})
os.environ.pop("DATABASE_URL", None)
os.environ.pop("JP_LLM_URL", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import DEMO_USERS  # noqa: E402

PASSWORDS = {role: (email, pw) for email, _, role, pw in DEMO_USERS}


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c
    shutil.rmtree(_TMP, ignore_errors=True)


def login(client: TestClient, role: str) -> TestClient:
    email, pw = PASSWORDS[role]
    client.cookies.clear()
    r = client.post("/v1/staff/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    return client


def run_text(client: TestClient, text: str, **extra) -> dict:
    r = client.post("/v1/checks", data={"text": text, "consent": "true", **extra})
    assert r.status_code == 202, r.text
    d = client.get(f"/v1/checks/{r.json()['checkId']}").json()
    assert d["status"] == "done", d
    return d


def png_bytes(text: str = "RL-D0142 Saudi Arabia") -> bytes:
    img = Image.new("RGB", (900, 400), "white")
    ImageDraw.Draw(img).text((40, 150), text, fill="black")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()
