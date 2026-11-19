"""Rate limiting on anonymous requests, and the skill passport credential."""
import json

from app import ratelimit
from app.config import settings
from app.passport import b64u, b64u_dec


def test_anonymous_checks_are_rate_limited(client):
    ratelimit.reset()
    object.__setattr__(settings, "rate_checks_per_device_hour", 3)
    try:
        codes = [client.post("/v1/checks", data={"text": "Saudi Arabia", "consent": "true"},
                             headers={"X-Device-Id": "device-under-test"}).status_code for _ in range(5)]
        assert codes[:3] == [202, 202, 202] and codes[3] == 429
        # another device is not blocked
        assert client.post("/v1/checks", data={"text": "Qatar", "consent": "true"},
                           headers={"X-Device-Id": "another-device"}).status_code == 202
    finally:
        object.__setattr__(settings, "rate_checks_per_device_hour", 1000)
        ratelimit.reset()


def test_credential_verifies_and_selective_disclosure(client):
    cred = client.post("/v1/passport/demo-credential").json()
    full = client.post("/v1/passport/verify", json={"presentation": cred["sdJwt"]}).json()
    assert full["signatureValid"] and not full["errors"]
    assert full["disclosed"]["trade"]["en"] == "Electrician"
    pick = [d["disclosure"] for d in cred["disclosures"] if d["name"] in ("trade", "level")]
    partial = client.post("/v1/passport/verify", json={"presentation": cred["jwt"] + "~" + "~".join(pick) + "~"}).json()
    assert partial["signatureValid"] and set(partial["disclosed"]) == {"trade", "level"}


def test_tampering_is_detected(client):
    cred = client.post("/v1/passport/demo-credential").json()
    h, p, s = cred["jwt"].split(".")
    payload = json.loads(b64u_dec(p))
    payload["validUntil"] = "2099-01-01T00:00:00Z"
    forged = ".".join([h, b64u(json.dumps(payload).encode()), s])
    r = client.post("/v1/passport/verify", json={"presentation": forged + "~"}).json()
    assert not r["signatureValid"] and "bad_signature" in r["errors"]
    fake = b64u(json.dumps(["salt", "level", {"en": "Level 9"}]).encode())
    r = client.post("/v1/passport/verify", json={"presentation": cred["jwt"] + "~" + fake + "~"}).json()
    assert r["signatureValid"] and "disclosure_not_signed" in r["errors"] and "level" not in r["disclosed"]
