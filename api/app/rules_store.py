"""Versioned rule tables.

Every row carries source_url, source_date, verified, entered_by (rule 7).
Editing a row never overwrites it: a new version is added and the old one is
kept, so any past evidence record can be traced to the exact rows it used.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import audit
from .config import settings
from .models import RuleRow, RuleVersion, User

TABLES = ["licence_snapshot", "cost_ceilings", "exchange_rates", "route_rules", "text_signals", "complaint_channels"]
LICENCE_STATUSES = {"active", "suspended", "cancelled", "expired"}


def _loc(d: Any, key: str) -> None:
    if not isinstance(d, dict) or not str(d.get("bn", "")).strip() or not str(d.get("en", "")).strip():
        raise HTTPException(422, detail=f"{key} needs both bn and en text")


def _patterns(d: dict) -> None:
    p = d.get("patterns")
    if not isinstance(p, list) or not p or not all(isinstance(x, str) and x.strip() for x in p):
        raise HTTPException(422, detail="patterns must be a non-empty list of text")


def validate(table: str, data: dict[str, Any]) -> None:
    if table not in TABLES:
        raise HTTPException(404, detail="unknown_table")
    if table == "licence_snapshot":
        for k in ("agency_id", "name_en", "name_bn", "licence_number"):
            if not str(data.get(k, "")).strip():
                raise HTTPException(422, detail=f"{k} is required")
        if data.get("status") not in LICENCE_STATUSES:
            raise HTTPException(422, detail="status must be active, suspended, cancelled or expired")
        _loc(data.get("district"), "district")
        _loc(data.get("division"), "division")
    elif table == "cost_ceilings":
        if not isinstance(data.get("amount_bdt"), (int, float)) or data["amount_bdt"] <= 0:
            raise HTTPException(422, detail="amount_bdt must be a positive number")
    elif table == "exchange_rates":
        if not isinstance(data.get("bdt_per_unit"), (int, float)) or data["bdt_per_unit"] <= 0:
            raise HTTPException(422, detail="bdt_per_unit must be a positive number")
    elif table == "route_rules":
        if data.get("severity") not in {"high", "note"}:
            raise HTTPException(422, detail="severity must be high or note")
        _patterns(data)
        _loc(data.get("title"), "title")
        _loc(data.get("reason"), "reason")
    elif table == "text_signals":
        if not isinstance(data.get("weight"), int) or not 0 < data["weight"] <= 5:
            raise HTTPException(422, detail="weight must be a whole number from 1 to 5")
        _patterns(data)
        _loc(data.get("title"), "title")
    elif table == "complaint_channels":
        if data.get("kind") not in {"phone", "web", "office"}:
            raise HTTPException(422, detail="kind must be phone, web or office")
        _loc(data.get("name"), "name")


# ---------------------------------------------------------------- reading
def current_rows(db: Session, table: str, include_inactive: bool = False) -> list[RuleRow]:
    q = select(RuleRow).where(RuleRow.table_name == table, RuleRow.is_current.is_(True))
    if not include_inactive:
        q = q.where(RuleRow.active.is_(True))
    return list(db.scalars(q.order_by(RuleRow.row_key)))


def table_version(db: Session, table: str) -> int:
    return db.scalar(select(func.max(RuleVersion.version)).where(RuleVersion.table_name == table)) or 0


@dataclass
class Snapshot:
    """The rule rows one check uses, frozen at the start of the check."""
    versions: dict[str, int]
    rows: dict[str, list[RuleRow]]

    def by_key(self, table: str) -> dict[str, RuleRow]:
        return {r.row_key: r for r in self.rows.get(table, [])}


def snapshot(db: Session) -> Snapshot:
    return Snapshot(
        versions={t: table_version(db, t) for t in TABLES},
        rows={t: current_rows(db, t) for t in TABLES},
    )


def usable_for_ok(row: RuleRow) -> bool:
    """A row may support a positive ("Verified") outcome only if it was checked
    against its source. Fictional demo rows count only while demo mode is on."""
    return row.verified or (row.demo and settings.demo_mode)


def source_ref(row: RuleRow) -> dict[str, Any]:
    return {
        "id": f"{row.table_name}:{row.row_key}",
        "name": {"bn": row.source_name_bn, "en": row.source_name_en},
        "url": row.source_url,
        "sourceDate": row.source_date,
        "verified": row.verified,
        "demo": row.demo,
        "note": row.note,
    }


def rule_ref(row: RuleRow, rule_id: str | None = None) -> dict[str, Any]:
    return {"table": row.table_name, "ruleId": rule_id or row.row_key, "rowVersion": row.version}


def row_out(row: RuleRow) -> dict[str, Any]:
    return {
        "table": row.table_name, "rowKey": row.row_key, "version": row.version, "data": row.data,
        "source": source_ref(row), "enteredBy": row.entered_by, "active": row.active,
        "createdAt": row.created_at.isoformat(),
    }


# ---------------------------------------------------------------- writing
def _bump(db: Session, table: str, actor_email: str, note: str) -> int:
    v = table_version(db, table) + 1
    db.add(RuleVersion(table_name=table, version=v, changed_by=actor_email, change_note=note[:500]))
    return v


def write_row(
    db: Session, table: str, row_key: str, data: dict[str, Any], source: dict[str, Any],
    actor: User | None, note: str, request: Request | None = None, active: bool = True,
    entered_by: str | None = None,
) -> RuleRow:
    validate(table, data)
    if not str(source.get("source_date", "")).strip():
        raise HTTPException(422, detail="source_date is required")
    if not (source.get("source_name_en") and source.get("source_name_bn")):
        raise HTTPException(422, detail="source name is required in bn and en")
    prev = db.scalar(select(RuleRow).where(RuleRow.table_name == table, RuleRow.row_key == row_key,
                                           RuleRow.is_current.is_(True)))
    before = row_out(prev) if prev else None
    if prev:
        prev.is_current = False
    row = RuleRow(
        table_name=table, row_key=row_key, version=(prev.version + 1) if prev else 1, data=data,
        source_name_bn=source["source_name_bn"], source_name_en=source["source_name_en"],
        source_url=(source.get("source_url") or None), source_date=str(source["source_date"])[:10],
        verified=bool(source.get("verified", False)), demo=bool(source.get("demo", False)),
        note=source.get("note"), entered_by=entered_by or (actor.email if actor else "seed"),
        active=active, is_current=True,
    )
    db.add(row)
    _bump(db, table, actor.email if actor else "seed", note or f"{'update' if prev else 'create'} {row_key}")
    db.commit()
    if actor is not None:
        audit.record(db, actor, f"rules.{'update' if prev else 'create'}", table, row_key,
                     before=before, after=row_out(row), request=request)
    return row
