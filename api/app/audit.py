"""Append-only, hash-chained audit log.

Each entry stores who, what, when, and before/after values. Its hash covers
the previous entry's hash, so editing or removing any row breaks the chain
(`verify_chain`). The database also refuses UPDATE and DELETE (db.py).
"""
from __future__ import annotations

import hashlib
import json
from datetime import timezone
from typing import Any

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AuditLog, User, utcnow
from .security import client_ip, keyed_hash

GENESIS = "0" * 64


def _digest(prev: str, entry: dict[str, Any]) -> str:
    canonical = json.dumps(entry, sort_keys=True, ensure_ascii=False, default=str, separators=(",", ":"))
    return hashlib.sha256((prev + canonical).encode()).hexdigest()


def _utc_naive(ts):
    return ts.astimezone(timezone.utc).replace(tzinfo=None) if ts.tzinfo else ts


def _entry_dict(row: AuditLog) -> dict[str, Any]:
    return {
        "ts": _utc_naive(row.ts).isoformat(timespec="microseconds"),
        "actor_id": row.actor_id, "actor_email": row.actor_email, "actor_role": row.actor_role,
        "action": row.action, "entity": row.entity, "entity_id": row.entity_id,
        "before": row.before, "after": row.after, "ip_hash": row.ip_hash,
    }


def record(
    db: Session,
    actor: User | None,
    action: str,
    entity: str,
    entity_id: str | None = None,
    before: Any = None,
    after: Any = None,
    request: Request | None = None,
    actor_email: str | None = None,
) -> AuditLog:
    last = db.scalar(select(AuditLog).order_by(AuditLog.id.desc()).limit(1))
    prev = last.hash if last else GENESIS
    row = AuditLog(
        ts=utcnow(),
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else actor_email,
        actor_role=actor.role if actor else None,
        action=action, entity=entity, entity_id=entity_id,
        before=before, after=after,
        ip_hash=keyed_hash(client_ip(request), 12) if request else None,
        prev_hash=prev, hash="",
    )
    row.hash = _digest(prev, _entry_dict(row))
    db.add(row)
    db.commit()
    return row


def verify_chain(db: Session) -> dict[str, Any]:
    prev = GENESIS
    count = 0
    for row in db.scalars(select(AuditLog).order_by(AuditLog.id)):
        count += 1
        if row.prev_hash != prev or _digest(prev, _entry_dict(row)) != row.hash:
            return {"intact": False, "entries": count, "brokenAt": row.id}
        prev = row.hash
    return {"intact": True, "entries": count, "brokenAt": None}
