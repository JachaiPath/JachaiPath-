"""Data Admin (rule tables) and Super Admin (users, audit, permissions, settings)."""
from __future__ import annotations

import csv
import io
import json
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import audit
from ..csvutil import safe_row
from ..db import get_db
from ..models import AuditLog, RuleRow, RuleVersion, Setting, User
from ..rbac import ACTIONS, MATRIX, MODULES, ROLES, require
from ..rules_store import TABLES, current_rows, row_out, table_version, write_row
from ..security import hash_password, password_problems, revoke_user_sessions

router = APIRouter(prefix="/v1/admin", tags=["admin"])


# ---------------------------------------------------------------- rule tables
@router.get("/rules")
def rule_tables(_: User = Depends(require("rules", "view")), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    out = []
    for t in TABLES:
        rows = current_rows(db, t, include_inactive=True)
        out.append({"table": t, "version": table_version(db, t), "rows": len(rows),
                    "active": sum(r.active for r in rows), "unverified": sum(not r.verified for r in rows if r.active),
                    "demo": sum(r.demo for r in rows if r.active)})
    return out


@router.get("/rules/versions")
def rule_versions(_: User = Depends(require("rules", "view")), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(select(RuleVersion).order_by(RuleVersion.id.desc()).limit(200))
    return [{"table": r.table_name, "version": r.version, "changedBy": r.changed_by, "note": r.change_note,
             "createdAt": r.created_at.isoformat()} for r in rows]


@router.get("/rules/{table}")
def rule_rows(table: str, _: User = Depends(require("rules", "view")), db: Session = Depends(get_db)) -> dict[str, Any]:
    if table not in TABLES:
        raise HTTPException(404, detail="unknown_table")
    return {"table": table, "version": table_version(db, table),
            "rows": [row_out(r) for r in current_rows(db, table, include_inactive=True)]}


@router.get("/rules/{table}/{row_key}/history")
def rule_history(table: str, row_key: str, _: User = Depends(require("rules", "view")),
                 db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.scalars(select(RuleRow).where(RuleRow.table_name == table, RuleRow.row_key == row_key)
                      .order_by(RuleRow.version.desc()))
    return [row_out(r) for r in rows]


class SourceIn(BaseModel):
    source_name_bn: str = Field(alias="sourceNameBn", min_length=2, max_length=300)
    source_name_en: str = Field(alias="sourceNameEn", min_length=2, max_length=300)
    source_url: str | None = Field(None, alias="sourceUrl", max_length=500)
    source_date: str = Field(alias="sourceDate", pattern=r"^\d{4}-\d{2}-\d{2}$")
    verified: bool = False
    demo: bool = False
    note: str | None = Field(None, max_length=1000)


class RuleIn(BaseModel):
    row_key: str | None = Field(None, alias="rowKey", min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_.:-]+$")
    data: dict[str, Any]
    source: SourceIn
    change_note: str = Field(alias="changeNote", min_length=3, max_length=500)
    active: bool = True


def _src(s: SourceIn) -> dict[str, Any]:
    if s.source_url and not s.source_url.startswith(("https://", "http://")):
        raise HTTPException(422, detail="source_url must start with http:// or https://")
    return s.model_dump()


@router.post("/rules/{table}", status_code=201)
def create_rule(table: str, body: RuleIn, request: Request, user: User = Depends(require("rules", "create")),
                db: Session = Depends(get_db)) -> dict[str, Any]:
    if not body.row_key:
        raise HTTPException(422, detail="rowKey is required")
    exists = db.scalar(select(RuleRow).where(RuleRow.table_name == table, RuleRow.row_key == body.row_key))
    if exists:
        raise HTTPException(409, detail="row_exists")
    return row_out(write_row(db, table, body.row_key, body.data, _src(body.source), user, body.change_note, request))


@router.put("/rules/{table}/{row_key}")
def update_rule(table: str, row_key: str, body: RuleIn, request: Request,
                user: User = Depends(require("rules", "edit")), db: Session = Depends(get_db)) -> dict[str, Any]:
    exists = db.scalar(select(RuleRow).where(RuleRow.table_name == table, RuleRow.row_key == row_key))
    if not exists:
        raise HTTPException(404, detail="not_found")
    return row_out(write_row(db, table, row_key, body.data, _src(body.source), user, body.change_note, request,
                             active=body.active))


@router.delete("/rules/{table}/{row_key}")
def deactivate_rule(table: str, row_key: str, request: Request, note: str = Query(min_length=3, max_length=500),
                    user: User = Depends(require("rules", "delete")), db: Session = Depends(get_db)) -> dict[str, Any]:
    cur = db.scalar(select(RuleRow).where(RuleRow.table_name == table, RuleRow.row_key == row_key,
                                          RuleRow.is_current.is_(True)))
    if not cur:
        raise HTTPException(404, detail="not_found")
    src = {"source_name_bn": cur.source_name_bn, "source_name_en": cur.source_name_en, "source_url": cur.source_url,
           "source_date": cur.source_date, "verified": cur.verified, "demo": cur.demo, "note": cur.note}
    row = write_row(db, table, row_key, cur.data, src, user, f"deactivate: {note}", request, active=False)
    return row_out(row)


# ---------------------------------------------------------------- users
def _user_out(u: User) -> dict[str, Any]:
    return {"id": u.id, "email": u.email, "displayName": u.display_name, "role": u.role, "active": u.active,
            "otpEnabled": u.otp_enabled, "demo": u.demo, "createdAt": u.created_at.isoformat(),
            "lastLoginAt": u.last_login_at.isoformat() if u.last_login_at else None}


@router.get("/users")
def users(_: User = Depends(require("users", "view")), db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return [_user_out(u) for u in db.scalars(select(User).order_by(User.id))]


class UserIn(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    display_name: str = Field(alias="displayName", min_length=2, max_length=120)
    role: str
    password: str = Field(max_length=200)


@router.post("/users", status_code=201)
def create_user(body: UserIn, request: Request, actor: User = Depends(require("users", "create")),
                db: Session = Depends(get_db)) -> dict[str, Any]:
    if body.role not in ROLES:
        raise HTTPException(422, detail="unknown_role")
    email = body.email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(409, detail="email_exists")
    problems = password_problems(body.password, email)
    if problems:
        raise HTTPException(422, detail={"password": problems})
    u = User(email=email, display_name=body.display_name.strip(), role=body.role,
             password_hash=hash_password(body.password))
    db.add(u)
    db.commit()
    audit.record(db, actor, "user.create", "user", str(u.id), after=_user_out(u), request=request)
    return _user_out(u)


class UserPatch(BaseModel):
    role: str | None = None
    active: bool | None = None
    display_name: str | None = Field(None, alias="displayName", min_length=2, max_length=120)
    otp_enabled: bool | None = Field(None, alias="otpEnabled")


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserPatch, request: Request, actor: User = Depends(require("users", "edit")),
                db: Session = Depends(get_db)) -> dict[str, Any]:
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, detail="not_found")
    if u.id == actor.id and (body.active is False or (body.role and body.role != u.role)):
        raise HTTPException(409, detail="cannot_change_own_role_or_access")
    if body.role is not None and body.role not in ROLES:
        raise HTTPException(422, detail="unknown_role")
    before = _user_out(u)
    for field, value in {"role": body.role, "active": body.active, "display_name": body.display_name,
                         "otp_enabled": body.otp_enabled}.items():
        if value is not None:
            setattr(u, field, value)
    db.commit()
    if body.active is False or (body.role and body.role != before["role"]):
        revoke_user_sessions(db, u.id)  # access changes take effect immediately
    audit.record(db, actor, "user.update", "user", str(u.id), before=before, after=_user_out(u), request=request)
    return _user_out(u)


@router.post("/users/{user_id}/revoke-sessions")
def revoke_sessions(user_id: int, request: Request, actor: User = Depends(require("users", "edit")),
                    db: Session = Depends(get_db)) -> dict[str, int]:
    if not db.get(User, user_id):
        raise HTTPException(404, detail="not_found")
    n = revoke_user_sessions(db, user_id)
    audit.record(db, actor, "user.revoke_sessions", "user", str(user_id), after={"revoked": n}, request=request)
    return {"revoked": n}


# ---------------------------------------------------------------- audit
def _audit_query(actor: str, action: str, entity: str, date_from: str, date_to: str):
    q = select(AuditLog)
    if actor:
        q = q.where(AuditLog.actor_email.ilike(f"%{actor}%"))
    if action:
        q = q.where(AuditLog.action.ilike(f"{action}%"))
    if entity:
        q = q.where(AuditLog.entity == entity)
    if date_from:
        q = q.where(AuditLog.ts >= _date(date_from, "from"))
    if date_to:
        q = q.where(AuditLog.ts < _date(date_to, "to"))
    return q


def _date(value: str, name: str) -> datetime:
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        raise HTTPException(422, detail=f"{name} must be an ISO date, e.g. 2026-11-20") from None


def _audit_out(r: AuditLog) -> dict[str, Any]:
    return {"id": r.id, "ts": r.ts.isoformat(), "actorEmail": r.actor_email, "actorRole": r.actor_role,
            "action": r.action, "entity": r.entity, "entityId": r.entity_id, "before": r.before, "after": r.after,
            "hash": r.hash[:12]}


@router.get("/audit")
def audit_log(actor: str = "", action: str = "", entity: str = "", date_from: str = Query("", alias="from"),
              date_to: str = Query("", alias="to"), page: int = Query(1, ge=1),
              page_size: int = Query(50, alias="pageSize", ge=10, le=200),
              _: User = Depends(require("audit", "view")), db: Session = Depends(get_db)) -> dict[str, Any]:
    q = _audit_query(actor, action, entity, date_from, date_to)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(AuditLog.id.desc()).offset((page - 1) * page_size).limit(page_size))
    return {"items": [_audit_out(r) for r in rows], "total": total, "page": page, "pageSize": page_size}


@router.get("/audit/verify")
def audit_verify(_: User = Depends(require("audit", "view")), db: Session = Depends(get_db)) -> dict[str, Any]:
    return audit.verify_chain(db)


@router.get("/audit/export.csv")
def audit_export(request: Request, actor: str = "", action: str = "", entity: str = "",
                 date_from: str = Query("", alias="from"), date_to: str = Query("", alias="to"),
                 user: User = Depends(require("audit", "export")), db: Session = Depends(get_db)) -> Response:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "ts", "actor_email", "actor_role", "action", "entity", "entity_id", "before", "after", "hash"])
    for r in db.scalars(_audit_query(actor, action, entity, date_from, date_to).order_by(AuditLog.id)):
        w.writerow(safe_row([r.id, r.ts.isoformat(), r.actor_email, r.actor_role, r.action, r.entity, r.entity_id,
                             None if r.before is None else json.dumps(r.before, ensure_ascii=False),
                             None if r.after is None else json.dumps(r.after, ensure_ascii=False), r.hash]))
    audit.record(db, user, "audit.export", "audit", None, request=request)
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="jachaipath-audit.csv"'})


# ---------------------------------------------------------------- permissions + settings
@router.get("/permissions")
def permissions(_: User = Depends(require("permissions", "view"))) -> dict[str, Any]:
    return {"modules": MODULES, "actions": ACTIONS, "roles": ROLES,
            "matrix": {r: {m: sorted(a) for m, a in mods.items()} for r, mods in MATRIX.items()}}


@router.get("/settings")
def get_settings(_: User = Depends(require("settings", "view")), db: Session = Depends(get_db)) -> dict[str, Any]:
    return {s.key: s.value for s in db.scalars(select(Setting))}


class SettingsIn(BaseModel):
    retention_days: int | None = Field(None, alias="retentionDays", ge=1, le=365)
    otp_required: bool | None = Field(None, alias="otpRequired")


@router.put("/settings")
def put_settings(body: SettingsIn, request: Request, user: User = Depends(require("settings", "configure")),
                 db: Session = Depends(get_db)) -> dict[str, Any]:
    before = {s.key: s.value for s in db.scalars(select(Setting))}
    for key, value in {"retention_days": body.retention_days, "otp_required": body.otp_required}.items():
        if value is not None:
            db.merge(Setting(key=key, value=value))
    db.commit()
    after = {s.key: s.value for s in db.scalars(select(Setting))}
    audit.record(db, user, "settings.update", "settings", None, before=before, after=after, request=request)
    return after
