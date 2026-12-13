"""First-run seeding.

- Roles and the permission matrix are re-synced on every start.
- Rule tables are loaded from /data only when empty (version 1).
- In demo mode only: demo staff accounts, fictional check history and a few
  open appeals, all flagged demo=True so the interface can label them.
"""
from __future__ import annotations

import json
import random
import secrets
from datetime import timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from .config import settings
from .countries import all_countries
from .models import (Agency, Appeal, Check, EvidenceRecord, Permission, Role, RuleRow, RuleVersion, Setting,
                     StaffSession, User, utcnow)
from .rbac import MATRIX, ROLES
from .security import hash_password, keyed_hash

# Demo staff accounts (demo mode only). Domain .test is reserved and never real.
DEMO_USERS = [
    ("officer@demo.jachaipath.test", "Demo Officer", "officer", "Meghna-River-2026"),
    ("reviewer@demo.jachaipath.test", "Demo Reviewer", "reviewer", "Padma-River-2026"),
    ("data@demo.jachaipath.test", "Demo Data Admin", "data_admin", "Jamuna-River-2026"),
    ("admin@demo.jachaipath.test", "Demo Super Admin", "super_admin", "Karnaphuli-River-2026"),
]


def _load(name: str) -> dict:
    return json.loads((settings.data_dir / "rules" / f"{name}.json").read_text(encoding="utf-8"))


def _row(table: str, key: str, data: dict, src: dict) -> RuleRow:
    return RuleRow(
        table_name=table, row_key=key, version=1, data=data,
        source_name_bn=src["source_name"]["bn"], source_name_en=src["source_name"]["en"],
        source_url=src.get("source_url"), source_date=src["source_date"],
        verified=bool(src.get("verified")), demo=bool(src.get("demo")), note=src.get("note"),
        entered_by=src.get("entered_by", "seed"), active=True, is_current=True,
    )


_SRC_KEYS = {"source_name", "source_url", "source_date", "verified", "entered_by", "demo", "note", "row_key"}


def seed_rules(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(RuleRow)):
        return
    tables: dict[str, list[RuleRow]] = {t: [] for t in
                                        ["licence_snapshot", "route_rules", "text_signals", "complaint_channels",
                                         "cost_ceilings", "exchange_rates"]}
    for name in ["licence_snapshot", "route_rules", "text_signals", "complaint_channels"]:
        doc = _load(name)
        for r in doc["rows"]:
            if r.get("demo") and not settings.demo_mode and name == "licence_snapshot":
                continue  # fictional agencies never load outside demo mode
            data = {k: v for k, v in r.items() if k not in _SRC_KEYS}
            if name == "text_signals":
                data["thresholds"] = doc["thresholds"]
            tables[name].append(_row(name, r["row_key"], data, r))
    official = settings.data_dir / "rules" / "licence_snapshot.official.json"
    if not settings.demo_mode and official.exists():  # real agencies only outside demo mode
        for r in json.loads(official.read_text(encoding="utf-8"))["rows"]:
            data = {k: v for k, v in r.items() if k not in _SRC_KEYS}
            tables["licence_snapshot"].append(_row("licence_snapshot", r["row_key"], data, r))
    for c in all_countries().values():
        cfg = c.raw
        if cfg.get("cost_ceiling"):
            cc = cfg["cost_ceiling"]
            tables["cost_ceilings"].append(_row("cost_ceilings", c.code, {"amount_bdt": cc["amount_bdt"],
                                                                          "country": c.code}, cc))
        er = cfg.get("exchange_rate")
        if er and not any(r.row_key == c.currency for r in tables["exchange_rates"]):
            tables["exchange_rates"].append(_row("exchange_rates", c.currency,
                                                 {"bdt_per_unit": er["bdt_per_unit"], "currency": c.currency}, er))
    for table, rows in tables.items():
        db.add_all(rows)
        db.add(RuleVersion(table_name=table, version=1, changed_by="seed", change_note="Loaded from /data"))
    for r in tables["licence_snapshot"]:
        d = r.data
        db.merge(Agency(id=d["agency_id"], name_en=d["name_en"], name_bn=d["name_bn"],
                        district_en=d["district"]["en"], district_bn=d["district"]["bn"],
                        division_en=d["division"]["en"], division_bn=d["division"]["bn"], demo=r.demo))
    db.commit()


def seed_access(db: Session) -> None:
    for name, desc in ROLES.items():
        db.merge(Role(name=name, description=desc))
    db.flush()
    db.execute(delete(Permission))
    for role, modules in MATRIX.items():
        for module, actions in modules.items():
            for action in sorted(actions):
                db.add(Permission(role=role, module=module, action=action))
    for key, value in {"retention_days": settings.retention_days, "otp_required": settings.otp_required}.items():
        if not db.get(Setting, key):
            db.add(Setting(key=key, value=value))
    if settings.demo_mode and settings.demo_staff and not db.scalar(select(func.count()).select_from(User)):
        for email, name, role, pw in DEMO_USERS:
            db.add(User(email=email, display_name=name, role=role, password_hash=hash_password(pw),
                        active=True, otp_enabled=False, demo=True))
    if not (settings.demo_mode and settings.demo_staff):
        # A database first started in demo mode still holds accounts whose passwords are published.
        published = {email for email, *_ in DEMO_USERS}
        for u in db.scalars(select(User).where(User.demo.is_(True), User.active.is_(True))):
            if u.email in published:
                u.active = False
                db.execute(update(StaffSession).where(StaffSession.user_id == u.id,
                                                      StaffSession.revoked_at.is_(None)).values(revoked_at=utcnow()))
    db.commit()


# ---------------------------------------------------------------- demo history
_SIGNAL_REASONS = {
    "licence_not_active": ("লাইসেন্স সক্রিয় নয়", "Licence is not active"),
    "cost_above_ceiling": ("খরচ সরকারি সীমার বেশি", "Cost is above the legal limit"),
    "visit_visa": ("কাজের জন্য ভিজিট ভিসা", "Visit visa offered for a job"),
    "pressure_wording": ("চাপ দেওয়ার মতো ভাষা", "Pressure wording"),
    "licence_not_found": ("লাইসেন্স নম্বর তালিকায় নেই", "Licence number not in the list"),
    "licence_name_mismatch": ("লাইসেন্স অন্য এজেন্সির", "Licence belongs to another agency"),
}


def seed_demo_history(db: Session) -> None:
    if not settings.demo_mode or db.scalar(select(func.count()).select_from(Check).where(Check.seeded.is_(True))):
        return
    rng = random.Random(2026)
    agencies = list(db.scalars(select(Agency)))
    if not agencies:
        return
    licence = {r.row_key: r.data for r in db.scalars(select(RuleRow).where(RuleRow.table_name == "licence_snapshot"))}
    inactive = {a for a, d in licence.items() if d["status"] != "active"}
    heavy = {"AG-003", "AG-011", "AG-019"}  # active agencies that often overcharge in the demo story
    countries = ["SA"] * 40 + ["MY"] * 20 + ["QA"] * 15 + ["AE"] * 12 + ["OM"] * 8 + ["KW"] * 5
    ceiling = 165000
    shared_phones = [keyed_hash(f"phone:demo-shared-{i}") for i in range(10)]
    templates = [keyed_hash(f"template:demo-{i}", 16) for i in range(8)]
    weights = [6 if a.id in inactive else 5 if a.id in heavy else 2 for a in agencies]
    now = utcnow()
    for i in range(980):
        day = int(168 * (rng.random() ** 0.8))  # 24 weeks of history, more checks in recent weeks
        created = now - timedelta(days=day, hours=rng.randint(0, 23), minutes=rng.randint(0, 59))
        agency = rng.choices(agencies, weights=weights)[0] if rng.random() > 0.12 else None
        country = rng.choice(countries)
        fee = float(rng.randrange(110_000, 520_000, 5_000))
        signal = None
        if agency is not None and agency.id in inactive:
            signal = "licence_not_active"
        elif country == "SA" and fee > ceiling and (agency is None or agency.id in heavy or rng.random() < 0.5):
            signal = "cost_above_ceiling"
        elif agency is None and rng.random() < 0.55:
            signal = rng.choice(["licence_not_found", "visit_visa", "pressure_wording"])
        elif rng.random() < 0.18:
            signal = rng.choice(["visit_visa", "pressure_wording", "licence_name_mismatch"])
        state = "high_risk" if signal else "could_not_verify"
        over = max(0.0, fee - ceiling) if country == "SA" else None
        phones = []
        if state == "high_risk" and rng.random() < 0.65:
            phones.append(rng.choice(shared_phones))
        else:
            phones.append(keyed_hash(f"phone:demo-unique-{i}"))
        template = rng.choice(templates) if state == "high_risk" and rng.random() < 0.5 else None
        check = Check(
            id="demo-" + secrets.token_urlsafe(8), created_at=created,
            completed_at=created + timedelta(milliseconds=rng.randint(1800, 9000)),
            status="done", input_kind=rng.choice(["image"] * 7 + ["text"] * 2 + ["pdf"]),
            locale="bn", steps=[], verdict_state=state, demo=True, seeded=True,
            agency_id=agency.id if agency else None, country_code=country, fee_bdt=fee,
            ceiling_bdt=float(ceiling) if country == "SA" else None, overcharge_bdt=over,
            duration_ms=int(rng.lognormvariate(8.3, 0.35)), phone_hashes=phones, template_hash=template,
            top_signal=signal,
        )
        db.add(check)
        db.add(EvidenceRecord(check_id=check.id, record={
            "demoHistory": True, "verdict": state, "country": country, "feeBdt": fee,
            "signals": ([{"code": signal, "severity": "high",
                          "title": {"bn": _SIGNAL_REASONS[signal][0], "en": _SIGNAL_REASONS[signal][1]}}]
                        if signal else []),
            "note": "Generated demo history: summary only, no full evidence record.",
        }))
    db.commit()
    seeded = list(db.scalars(select(Check).where(Check.seeded.is_(True), Check.verdict_state == "high_risk").limit(4)))
    reasons = ["wrong_agency", "wrong_amount", "misread", "other"]
    for i, c in enumerate(seeded):
        db.add(Appeal(reference_code=f"DEMO-{1000 + i}", check_id=c.id, reason=reasons[i % 4],
                      message="Demo appeal text. / ডেমো আপিলের লেখা।", status="open", demo=True,
                      created_at=c.created_at + timedelta(hours=5)))
    db.commit()


def seed_all(db: Session) -> None:
    seed_access(db)
    seed_rules(db)
    seed_demo_history(db)


if __name__ == "__main__":  # python -m app.seed  (make seed): migrate, then seed an empty database
    from sqlalchemy import func as _f

    from .db import SessionLocal, migrate
    from .models import RuleRow as _R

    migrate()
    _db = SessionLocal()
    try:
        seed_all(_db)
        print(f"rule rows: {_db.scalar(select(_f.count()).select_from(_R))}, "
              f"demo checks: {_db.scalar(select(_f.count()).select_from(Check).where(Check.seeded.is_(True)))} "
              f"(demo mode {'on' if settings.demo_mode else 'off'}; seeding only fills an empty database)")
    finally:
        _db.close()
