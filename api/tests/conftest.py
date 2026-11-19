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
    "MODEL_PROFILE": "mock",
    "MODELS_DIR": os.path.join(_TMP, "models"),
})
os.environ.pop("DATABASE_URL", None)
for _k in ("JP_LLM_URL", "LLM_URL", "JP_WORKER_MODE"):
    os.environ.pop(_k, None)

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
    return {**d, "deleteToken": r.json()["deleteToken"]}


def png_bytes(text: str = "RL-D0142 Saudi Arabia", ocr_text: str | None = None) -> bytes:
    """A PNG with `text` drawn on it. `ocr_text` is stored in a PNG text chunk that the mock
    OCR returns (the mock profile has no real OCR)."""
    from PIL import PngImagePlugin

    img = Image.new("RGB", (900, 400), "white")
    draw = ImageDraw.Draw(img)
    for i, line in enumerate(text.splitlines() or [""]):
        draw.text((40, 60 + 28 * i), line, fill="black")
    for x in range(0, 900, 30):  # a sharp border, so the blur gate passes
        draw.rectangle((x, 0, x + 14, 14), fill="black")
        draw.rectangle((x, 386, x + 14, 400), fill="black")
    info = PngImagePlugin.PngInfo()
    if ocr_text is not None:
        info.add_itxt("jp-ocr-text", ocr_text)
    buf = io.BytesIO()
    img.save(buf, "PNG", pnginfo=info)
    return buf.getvalue()
