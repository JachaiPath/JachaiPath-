"""Passwords, staff sessions, one-time codes and outgoing email.

- Passwords: scrypt (stdlib), per-user salt, constant-time compare.
- Sessions: random token in an httpOnly cookie; only its SHA-256 is stored,
  so a database leak does not leak usable sessions. Expiry + revocation.
- One-time codes: 6 digits, 10 minutes, 5 attempts, stored hashed.
- Email: SMTP when JP_SMTP_HOST is set, otherwise written to var/outbox
  (development) so codes can be read without a mail server.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import OtpChallenge, StaffSession, User, utcnow

COOKIE_NAME = "jp_session"
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}

COMMON_PASSWORDS = {
    "password", "password123", "123456789012", "qwertyuiopas", "bangladesh123",
    "admin1234567", "letmein12345", "iloveyou1234", "welcome12345", "dhaka1234567",
}


# ---------------------------------------------------------------- passwords
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **_SCRYPT)
    return "scrypt${n}${r}${p}${s}${h}".format(
        **_SCRYPT, s=base64.b64encode(salt).decode(), h=base64.b64encode(dk).decode()
    )


def verify_password(password: str, stored: str) -> bool:
    try:
        _, n, r, p, s, h = stored.split("$")
        dk = hashlib.scrypt(password.encode(), salt=base64.b64decode(s), dklen=32, n=int(n), r=int(r), p=int(p))
        return hmac.compare_digest(dk, base64.b64decode(h))
    except (ValueError, TypeError):
        return False


def password_problems(password: str, email: str = "") -> list[str]:
    """Returns machine-readable reasons; empty list means the password is acceptable."""
    problems = []
    if len(password) < 12:
        problems.append("too_short")
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        problems.append("needs_letters_and_numbers")
    if password.lower() in COMMON_PASSWORDS:
        problems.append("too_common")
    local = email.split("@")[0].lower()
    if local and len(local) >= 4 and local in password.lower():
        problems.append("contains_email")
    return problems


# ---------------------------------------------------------------- tokens
def sha256(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def keyed_hash(value: str, length: int = 16) -> str:
    """HMAC with the server secret: lets us link equal values without storing them."""
    return hmac.new(settings.secret_key.encode(), value.encode(), hashlib.sha256).hexdigest()[:length]


def client_ip(request: Request) -> str:
    if settings.trust_proxy:
        # The right-most entry is the one added by our own web server (web/serve.mjs);
        # entries to its left can be written by the client and are ignored.
        fwd = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()]
        if fwd:
            return fwd[-1]
    return request.client.host if request.client else "unknown"


def create_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    now = utcnow()
    db.add(StaffSession(token_hash=sha256(token), user_id=user.id, created_at=now,
                        expires_at=now + timedelta(hours=settings.session_hours), last_seen_at=now))
    user.last_login_at = now
    db.commit()
    return token


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def session_from_request(db: Session, request: Request) -> tuple[StaffSession, User] | None:
    token = request.cookies.get(COOKIE_NAME)
    auth = request.headers.get("authorization", "")
    if not token and auth.lower().startswith("bearer "):
        token = auth[7:].strip()
    if not token:
        return None
    sess = db.get(StaffSession, sha256(token))
    if not sess or sess.revoked_at is not None or _aware(sess.expires_at) <= utcnow():
        return None
    user = db.get(User, sess.user_id)
    if not user or not user.active:
        return None
    sess.last_seen_at = utcnow()
    db.commit()
    return sess, user


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    found = session_from_request(db, request)
    if not found:
        raise HTTPException(status_code=401, detail="not_signed_in")
    request.state.user = found[1]
    return found[1]


def revoke_user_sessions(db: Session, user_id: int) -> int:
    rows = db.scalars(select(StaffSession).where(StaffSession.user_id == user_id, StaffSession.revoked_at.is_(None))).all()
    for r in rows:
        r.revoked_at = utcnow()
    db.commit()
    return len(rows)


# ---------------------------------------------------------------- one-time codes
def create_otp(db: Session, user: User, purpose: str) -> tuple[str, str]:
    code = f"{secrets.randbelow(10**6):06d}"
    cid = secrets.token_urlsafe(24)
    db.add(OtpChallenge(id=cid, user_id=user.id, purpose=purpose, code_hash=sha256(cid + code),
                        expires_at=utcnow() + timedelta(minutes=10)))
    db.commit()
    return cid, code


def consume_otp(db: Session, challenge_id: str, code: str, purpose: str) -> User | None:
    ch = db.get(OtpChallenge, challenge_id)
    if not ch or ch.purpose != purpose or ch.used_at is not None or _aware(ch.expires_at) <= utcnow():
        return None
    ch.attempts += 1
    if ch.attempts > 5:
        db.commit()
        return None
    if not hmac.compare_digest(ch.code_hash, sha256(challenge_id + code.strip())):
        db.commit()
        return None
    ch.used_at = utcnow()
    db.commit()
    return db.get(User, ch.user_id)


# ---------------------------------------------------------------- email
def send_email(to: str, subject: str, body: str) -> None:
    if settings.smtp_host:  # pragma: no cover - needs a mail server
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = settings.smtp_from, to, subject
        msg.set_content(body)
        with smtplib.SMTP(settings.smtp_host) as s:
            s.send_message(msg)
        return
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
    safe_to = "".join(c if c.isalnum() else "_" for c in to)
    (settings.outbox_dir / f"{stamp}-{safe_to}.txt").write_text(
        f"To: {to}\nSubject: {subject}\n\n{body}\n", encoding="utf-8")
