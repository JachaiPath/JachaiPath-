"""Staff sign-in: email + password, optional one-time code by email,
password reset, sign-out, session revocation. Every event is audited."""
from __future__ import annotations

import secrets
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import audit, ratelimit
from ..config import settings
from ..db import get_db
from ..models import Setting, StaffSession, User
from ..rbac import permissions_for
from ..security import (COOKIE_NAME, client_ip, consume_otp, create_otp, create_session, current_user, hash_password,
                        keyed_hash, password_problems, revoke_user_sessions, send_email, session_from_request,
                        verify_password)

router = APIRouter(prefix="/v1/staff/auth", tags=["staff-auth"])


def me_payload(user: User) -> dict[str, Any]:
    return {"user": {"id": user.id, "email": user.email, "displayName": user.display_name, "role": user.role,
                     "demo": user.demo},
            "permissions": permissions_for(user.role), "demoMode": settings.demo_mode}


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(COOKIE_NAME, token, httponly=True, samesite="lax", secure=settings.cookie_secure,
                        max_age=settings.session_hours * 3600, path="/")


def _otp_required(db: Session, user: User) -> bool:
    s = db.get(Setting, "otp_required")
    return bool(s and s.value) or user.otp_enabled


_DUMMY_HASH = hash_password(secrets.token_urlsafe(24))


class LoginIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> dict[str, Any]:
    email = body.email.strip().lower()
    ip = client_ip(request)
    limit = settings.rate_login_per_ip_15min
    ratelimit.hit("login:" + keyed_hash("ip:" + ip), limit, 900)
    # Per account and address, so one address cannot lock a staff member out; plus a much higher
    # account-wide cap against guessing spread over many addresses.
    ratelimit.hit("login:acct-ip:" + keyed_hash(email + "|" + ip), limit, 900)
    ratelimit.hit("login:acct:" + keyed_hash(email), limit * 10, 900)
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    # Always run scrypt, so the response time does not reveal which emails are staff accounts.
    stored = user.password_hash if user else _DUMMY_HASH
    if not verify_password(body.password, stored) or not user or not user.active:
        audit.record(db, None, "auth.login_failed", "user", None, request=request, actor_email=email)
        raise HTTPException(401, detail="invalid_credentials")
    if _otp_required(db, user):
        cid, code = create_otp(db, user, "login")
        send_email(user.email, "JachaiPath sign-in code",
                   f"Your sign-in code is {code}. It expires in 10 minutes.\nIf you did not try to sign in, tell your administrator.")
        audit.record(db, user, "auth.otp_sent", "user", str(user.id), request=request)
        return {"otpRequired": True, "challengeId": cid}
    token = create_session(db, user)
    _set_cookie(response, token)
    audit.record(db, user, "auth.login", "user", str(user.id), request=request)
    return {"otpRequired": False, **me_payload(user)}


class OtpIn(BaseModel):
    challenge_id: str = Field(alias="challengeId", max_length=64)
    code: str = Field(max_length=12)


@router.post("/otp")
def otp(body: OtpIn, request: Request, response: Response, db: Session = Depends(get_db)) -> dict[str, Any]:
    ratelimit.hit("otp:" + keyed_hash("ip:" + client_ip(request)), 20, 900)
    user = consume_otp(db, body.challenge_id, body.code, "login")
    if not user or not user.active:
        audit.record(db, None, "auth.otp_failed", "user", None, request=request)
        raise HTTPException(401, detail="invalid_code")
    token = create_session(db, user)
    _set_cookie(response, token)
    audit.record(db, user, "auth.login", "user", str(user.id), request=request, after={"otp": True})
    return {"otpRequired": False, **me_payload(user)}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> dict[str, bool]:
    found = session_from_request(db, request)
    if found:
        sess, user = found
        from ..models import utcnow

        sess.revoked_at = utcnow()
        db.commit()
        audit.record(db, user, "auth.logout", "user", str(user.id), request=request)
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"signedOut": True}


@router.get("/me")
def me(user: User = Depends(current_user)) -> dict[str, Any]:
    return me_payload(user)


class ResetRequestIn(BaseModel):
    email: str = Field(max_length=254)


@router.post("/password-reset/request")
def reset_request(body: ResetRequestIn, request: Request, db: Session = Depends(get_db)) -> dict[str, Any]:
    ratelimit.hit("reset:" + keyed_hash("ip:" + client_ip(request)), 5, 900)
    user = db.scalar(select(User).where(func.lower(User.email) == body.email.strip().lower()))
    if user and user.active:
        cid, code = create_otp(db, user, "reset")
        send_email(user.email, "JachaiPath password reset",
                   f"Reset code: {code}\nReset link: /bn/staff/reset?challenge={cid}\nThe code expires in 10 minutes.")
        audit.record(db, user, "auth.reset_requested", "user", str(user.id), request=request)
        return {"sent": True, "challengeId": cid}
    # Same answer either way, so the form can't be used to discover accounts.
    return {"sent": True, "challengeId": secrets.token_urlsafe(24)}


class ResetConfirmIn(BaseModel):
    challenge_id: str = Field(alias="challengeId", max_length=64)
    code: str = Field(max_length=12)
    new_password: str = Field(alias="newPassword", max_length=200)


@router.post("/password-reset/confirm")
def reset_confirm(body: ResetConfirmIn, request: Request, db: Session = Depends(get_db)) -> dict[str, bool]:
    user = consume_otp(db, body.challenge_id, body.code, "reset")
    if not user:
        raise HTTPException(400, detail="invalid_code")
    problems = password_problems(body.new_password, user.email)
    if problems:
        raise HTTPException(422, detail={"password": problems})
    user.password_hash = hash_password(body.new_password)
    db.commit()
    revoke_user_sessions(db, user.id)
    audit.record(db, user, "auth.password_reset", "user", str(user.id), request=request)
    return {"reset": True}


class ChangePasswordIn(BaseModel):
    current: str = Field(max_length=200)
    new: str = Field(max_length=200)


@router.post("/change-password")
def change_password(body: ChangePasswordIn, request: Request, user: User = Depends(current_user),
                    db: Session = Depends(get_db)) -> dict[str, bool]:
    user = db.get(User, user.id)
    if not verify_password(body.current, user.password_hash):
        raise HTTPException(401, detail="invalid_credentials")
    problems = password_problems(body.new, user.email)
    if problems:
        raise HTTPException(422, detail={"password": problems})
    user.password_hash = hash_password(body.new)
    db.commit()
    found = session_from_request(db, request)
    keep = found[0].token_hash if found else None
    for s in db.scalars(select(StaffSession).where(StaffSession.user_id == user.id, StaffSession.revoked_at.is_(None))):
        if s.token_hash != keep:
            from ..models import utcnow

            s.revoked_at = utcnow()
    db.commit()
    audit.record(db, user, "auth.password_changed", "user", str(user.id), request=request)
    return {"changed": True}
