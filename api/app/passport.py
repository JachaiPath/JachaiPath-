"""Skill passport: one W3C Verifiable Credential (VC Data Model 2.0) secured
as an SD-JWT with ES256, so the holder chooses which fields to disclose.

Format (SD-JWT): <issuer-signed JWT>~<disclosure>~<disclosure>~
- Each selectively disclosable claim is a disclosure: base64url(JSON [salt, name, value]).
- The signed JWT carries only SHA-256 digests of the disclosures in
  credentialSubject._sd, so hidden fields cannot be guessed (random salt) and
  shown fields cannot be altered (digest must match).
- The verify page checks the signature in the browser with the public key
  from /v1/passport/jwks; the server offers the same check at /v1/passport/verify.

DEMO ONLY: the issuer is a demo key generated on first run, and the holder is
the fictional "Demo Worker". Issuer identity for real use: [FILL IN].
"""
from __future__ import annotations

import base64
import hashlib
import json
import secrets
import time
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

from .config import settings

ISSUER_ID = "did:web:demo-issuer.jachaipath.test"  # .test is reserved; [FILL IN] real issuer DID
ISSUER_NAME = {"bn": "যাচাইপথ ডেমো সনদদাতা", "en": "JachaiPath demo issuer"}
DEMO_CLAIMS = {
    "holderName": {"bn": "ডেমো কর্মী", "en": "Demo Worker"},
    "trade": {"bn": "ইলেকট্রিশিয়ান", "en": "Electrician"},
    "level": {"bn": "স্তর ২ (ডেমো)", "en": "Level 2 (demo)"},
    "assessedOn": "2026-10-28",
    "testCentre": {"bn": "ডেমো প্রশিক্ষণ কেন্দ্র, ঢাকা", "en": "Demo training centre, Dhaka"},
    "result": {"bn": "উত্তীর্ণ", "en": "Passed"},
}


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def b64u_dec(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _key() -> ec.EllipticCurvePrivateKey:
    path = settings.keys_dir / "issuer-es256.pem"
    if path.exists():
        return serialization.load_pem_private_key(path.read_bytes(), password=None)  # type: ignore[return-value]
    key = ec.generate_private_key(ec.SECP256R1())
    path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                       serialization.NoEncryption()))
    return key


def public_jwk() -> dict[str, str]:
    nums = _key().public_key().public_numbers()
    jwk = {"kty": "EC", "crv": "P-256", "x": b64u(nums.x.to_bytes(32, "big")), "y": b64u(nums.y.to_bytes(32, "big"))}
    thumb = json.dumps({"crv": jwk["crv"], "kty": jwk["kty"], "x": jwk["x"], "y": jwk["y"]}, separators=(",", ":"))
    return {**jwk, "kid": b64u(hashlib.sha256(thumb.encode()).digest()), "alg": "ES256", "use": "sig"}


def _sign(signing_input: bytes) -> str:
    der = _key().sign(signing_input, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return b64u(r.to_bytes(32, "big") + s.to_bytes(32, "big"))  # JWS ES256 = raw r||s


def disclosure_digest(disclosure: str) -> str:
    return b64u(hashlib.sha256(disclosure.encode("ascii")).digest())


def issue_demo() -> dict[str, Any]:
    now = int(time.time())
    disclosures = []
    for name, value in DEMO_CLAIMS.items():
        d = b64u(json.dumps([b64u(secrets.token_bytes(16)), name, value], ensure_ascii=False,
                            separators=(",", ":")).encode())
        disclosures.append({"name": name, "value": value, "disclosure": d})
    jwk = public_jwk()
    header = {"alg": "ES256", "typ": "vc+sd-jwt", "kid": jwk["kid"]}
    payload = {
        "@context": ["https://www.w3.org/ns/credentials/v2"],
        "type": ["VerifiableCredential", "SkillCertificate"],
        "issuer": {"id": ISSUER_ID, "name": ISSUER_NAME},
        "validFrom": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "validUntil": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now + 3 * 365 * 86400)),
        "credentialSubject": {"_sd": sorted(disclosure_digest(d["disclosure"]) for d in disclosures)},
        "_sd_alg": "sha-256",
        "iat": now,
        "jti": "urn:uuid:" + secrets.token_hex(16),
        "demo": True,
    }
    signing_input = (b64u(json.dumps(header, separators=(",", ":")).encode()) + "." +
                     b64u(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()))
    jwt = signing_input + "." + _sign(signing_input.encode())
    return {"sdJwt": jwt + "~" + "~".join(d["disclosure"] for d in disclosures) + "~",
            "jwt": jwt, "disclosures": disclosures, "issuer": {"id": ISSUER_ID, "name": ISSUER_NAME, "jwk": jwk},
            "jti": payload["jti"], "demo": True}


def verify(presentation: str, revoked: set[str] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {"signatureValid": False, "disclosed": {}, "errors": [], "issuer": None,
                           "validFrom": None, "validUntil": None, "revoked": False, "demo": False}
    try:
        parts = presentation.strip().split("~")
        jwt, discs = parts[0], [p for p in parts[1:] if p]
        h, p, sig = jwt.split(".")
        header = json.loads(b64u_dec(h))
        payload = json.loads(b64u_dec(p))
    except Exception:  # noqa: BLE001
        out["errors"].append("malformed")
        return out
    jwk = public_jwk()
    if header.get("alg") != "ES256" or header.get("kid") != jwk["kid"]:
        out["errors"].append("unknown_key")
        return out
    raw = b64u_dec(sig)
    try:
        der = encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big"))
        _key().public_key().verify(der, f"{h}.{p}".encode(), ec.ECDSA(hashes.SHA256()))
        out["signatureValid"] = True
    except (InvalidSignature, ValueError):
        out["errors"].append("bad_signature")
        return out
    out.update({"issuer": payload.get("issuer"), "validFrom": payload.get("validFrom"),
                "validUntil": payload.get("validUntil"), "type": payload.get("type"), "demo": payload.get("demo", False),
                "jti": payload.get("jti")})
    digests = set(payload.get("credentialSubject", {}).get("_sd", []))
    for d in discs:
        if disclosure_digest(d) not in digests:
            out["errors"].append("disclosure_not_signed")
            continue
        try:
            _salt, name, value = json.loads(b64u_dec(d))
            out["disclosed"][name] = value
        except Exception:  # noqa: BLE001
            out["errors"].append("malformed_disclosure")
    if payload.get("validUntil") and payload["validUntil"] < time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()):
        out["errors"].append("expired")
    if revoked and payload.get("jti") in revoked:
        out["revoked"] = True
        out["errors"].append("revoked")
    return out
