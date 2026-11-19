"""Rule 6: redaction, image deletion, consent and delete-my-data."""
from app.config import settings
from app.ml.tesseract import tesseract_info
from app.privacy import redact

from .conftest import png_bytes, run_text


def test_redaction_masks_ids_passports_and_phones():
    r = redact("NID 1987654321123, passport AB1234567, call ০১৭১২-৩৪৫৬৭৮ or +8801812345678. Fee 4,50,000")
    assert "1987654321123" not in r.text and "AB1234567" not in r.text
    assert "৩৪৫৬৭৮" not in r.text and "8801812345678" not in r.text
    assert "4,50,000" in r.text  # money is not a phone number
    assert r.id_numbers == 1 and r.passports == 1 and len(r.phone_hashes) == 2
    assert redact("call 01712345678").phone_hashes == redact("call ০১৭১২৩৪৫৬৭৮").phone_hashes


def test_stored_text_is_redacted(client):
    d = run_text(client, "Agent phone 01712-345678, NID 1987654321123, passport AB1234567. Saudi Arabia.")
    stored = d["evidence"]["input"]["text"]
    assert "345678" not in stored and "1987654321123" not in stored and "AB1234567" not in stored
    assert d["evidence"]["input"]["redactions"] == {"phones": 1, "ids": 1, "passports": 1}


def test_consent_is_required(client):
    r = client.post("/v1/checks", data={"text": "Saudi Arabia"})
    assert r.status_code == 400 and r.json()["detail"] == "consent_required"


def test_image_deleted_without_consent(client):
    r = client.post("/v1/checks", data={"consent": "true"}, files={"file": ("offer.png", png_bytes(), "image/png")})
    cid = r.json()["checkId"]
    d = client.get(f"/v1/checks/{cid}").json()
    assert d["status"] == "done"
    assert not list(settings.tmp_dir.glob(f"{cid}*"))
    assert not list(settings.uploads_dir.glob(f"{cid}*"))
    assert d["evidence"]["input"]["imageKept"] is False
    if settings.model_profile == "mock" or not tesseract_info()[0]:  # mock OCR has no text for this image
        assert "ocr_unavailable" in {m["code"] for m in d["evidence"]["missing"]}


def test_image_kept_with_consent_then_deleted_on_request(client):
    r = client.post("/v1/checks", data={"consent": "true", "keepImage": "true"},
                    files={"file": ("offer.png", png_bytes(), "image/png")})
    cid = r.json()["checkId"]
    assert client.get(f"/v1/checks/{cid}").json()["evidence"]["input"]["imageKept"] is True
    assert (settings.uploads_dir / f"{cid}.jpg").exists()
    assert client.delete(f"/v1/checks/{cid}", headers={"X-Delete-Token": r.json()["deleteToken"]}).json() == {"deleted": True}
    assert not (settings.uploads_dir / f"{cid}.jpg").exists()
    assert client.get(f"/v1/checks/{cid}").status_code == 404


def test_unsupported_file_is_rejected(client):
    r = client.post("/v1/checks", data={"consent": "true"}, files={"file": ("x.exe", b"MZ\x90\x00binary", "application/octet-stream")})
    assert r.status_code == 415
    assert not list(settings.tmp_dir.glob("*"))


def test_appeal_message_is_redacted(client):
    cid = run_text(client, "Saudi Arabia")["id"]
    code = client.post("/v1/appeals", json={"checkId": cid, "reason": "misread",
                                            "message": "My number is 01712345678"}).json()["referenceCode"]
    assert client.get(f"/v1/appeals/{code}").json()["status"] == "open"
    from app.db import SessionLocal
    from app.models import Appeal
    from sqlalchemy import select
    with SessionLocal() as db:
        msg = db.scalar(select(Appeal.message).where(Appeal.reference_code == code))
    assert "01712345678" not in msg
