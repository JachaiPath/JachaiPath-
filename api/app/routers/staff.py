"""Officer / Reviewer endpoints. Aggregates and evidence only: no table here
holds worker identity, so none can be returned."""
from __future__ import annotations

import csv
import io
import statistics
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import audit
from ..csvutil import safe_row
from ..db import get_db
from ..models import Agency, Appeal, Check, EvidenceRecord, User, utcnow
from ..rbac import require
from ..rules_store import current_rows, source_ref
from ..config import settings
from ..pipeline import cluster
from ..pipeline.text import norm

router = APIRouter(prefix="/v1/staff", tags=["staff"])
STATES = ("verified", "could_not_verify", "high_risk")


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _done_checks(db: Session, start: datetime, end: datetime | None = None) -> list[Check]:
    q = select(Check).where(Check.status == "done", Check.created_at >= start)
    if end is not None:
        q = q.where(Check.created_at < end)
    return list(db.scalars(q))


def _stats(rows: list[Check]) -> dict[str, Any]:
    n = len(rows)
    high = sum(1 for r in rows if r.verdict_state == "high_risk")
    over = [r.overcharge_bdt for r in rows if r.overcharge_bdt and r.overcharge_bdt > 0]
    dur = [r.duration_ms for r in rows if r.duration_ms]
    return {"checks": n, "highRiskShare": (high / n) if n else None,
            "avgOverchargeBdt": (sum(over) / len(over)) if over else None, "overchargeBasis": len(over),
            "medianTimeToVerdictMs": statistics.median(dur) if dur else None,
            "verdictMix": {s: sum(1 for r in rows if r.verdict_state == s) for s in STATES}}


@router.get("/dashboard/kpis")
def kpis(days: int = Query(84, ge=1, le=366), _: User = Depends(require("dashboard", "view")),
         db: Session = Depends(get_db)) -> dict[str, Any]:
    now = utcnow()
    cur = _done_checks(db, now - timedelta(days=days))
    prev = _done_checks(db, now - timedelta(days=2 * days), now - timedelta(days=days))
    return {"periodDays": days, "current": _stats(cur), "previous": _stats(prev),
            "demo": any(c.demo for c in cur), "generatedAt": now.isoformat()}


@router.get("/dashboard/trend")
def trend(weeks: int = Query(12, ge=2, le=52), _: User = Depends(require("dashboard", "view")),
          db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    now = utcnow()
    start_week = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    first = start_week - timedelta(weeks=weeks - 1)
    buckets = {first + timedelta(weeks=i): Counter() for i in range(weeks)}
    for c in _done_checks(db, first):
        ts = _aware(c.created_at)
        wk = (ts - timedelta(days=ts.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
        if wk in buckets:
            buckets[wk][c.verdict_state] += 1
    return [{"weekStart": wk.date().isoformat(), "verified": b["verified"], "couldNotVerify": b["could_not_verify"],
             "highRisk": b["high_risk"], "total": sum(b.values())} for wk, b in buckets.items()]


@router.get("/dashboard/districts")
def districts(days: int = Query(84, ge=1, le=366), _: User = Depends(require("dashboard", "view")),
              db: Session = Depends(get_db)) -> dict[str, Any]:
    """Where the agencies behind checked offers have their office (not where workers live)."""
    agencies = {a.id: a for a in db.scalars(select(Agency))}
    by_d: dict[str, dict[str, Any]] = {}
    for c in _done_checks(db, utcnow() - timedelta(days=days)):
        a = agencies.get(c.agency_id or "")
        if not a:
            continue
        d = by_d.setdefault(a.district_en, {"district": {"bn": a.district_bn, "en": a.district_en},
                                            "division": {"bn": a.division_bn, "en": a.division_en},
                                            "checks": 0, "highRisk": 0, "agencies": set()})
        d["checks"] += 1
        d["highRisk"] += c.verdict_state == "high_risk"
        d["agencies"].add(a.id)
    rows = sorted(({**v, "agencies": len(v["agencies"])} for v in by_d.values()),
                  key=lambda r: (-r["highRisk"], -r["checks"]))
    div: dict[str, dict[str, Any]] = {}
    for r in rows:
        d = div.setdefault(r["division"]["en"], {"division": r["division"], "checks": 0, "highRisk": 0, "districts": 0})
        d["checks"] += r["checks"]
        d["highRisk"] += r["highRisk"]
        d["districts"] += 1
    return {"districts": rows, "divisions": sorted(div.values(), key=lambda r: -r["highRisk"]),
            "basis": "agency_office", "unknownAgencyChecks": None}


def _licence_rows(db: Session) -> dict[str, Any]:
    return {r.data["agency_id"]: r for r in current_rows(db, "licence_snapshot", include_inactive=True)}


def _agency_stats(db: Session, days: int) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = defaultdict(lambda: {"checks": 0, "highRisk": 0, "over": [], "last": None,
                                                          "signals": Counter()})
    for c in _done_checks(db, utcnow() - timedelta(days=days)):
        if not c.agency_id:
            continue
        s = out[c.agency_id]
        s["checks"] += 1
        if c.verdict_state == "high_risk":
            s["highRisk"] += 1
            if c.top_signal:
                s["signals"][c.top_signal] += 1
        if c.overcharge_bdt and c.overcharge_bdt > 0:
            s["over"].append(c.overcharge_bdt)
        ts = _aware(c.created_at)
        s["last"] = max(s["last"], ts) if s["last"] else ts
    return out


@router.get("/agencies")
def agencies(
    q: str = "", status: str = "", division: str = "", min_high_risk: int = Query(1, alias="minHighRisk", ge=0),
    sort: str = "highRisk", direction: str = Query("desc", alias="dir"), page: int = Query(1, ge=1),
    page_size: int = Query(20, alias="pageSize", ge=5, le=100), days: int = Query(84, ge=1, le=366),
    _: User = Depends(require("agencies", "view")), db: Session = Depends(get_db),
) -> dict[str, Any]:
    stats = _agency_stats(db, days)
    lic = _licence_rows(db)
    items = []
    for a in db.scalars(select(Agency)):
        s = stats.get(a.id, {"checks": 0, "highRisk": 0, "over": [], "last": None, "signals": Counter()})
        row = lic.get(a.id)
        st = row.data["status"] if row else "unknown"
        if s["highRisk"] < min_high_risk or (status and st != status) or (division and a.division_en != division):
            continue
        hay = f"{a.name_en} {a.name_bn} {row.data['licence_number'] if row else ''}".lower()
        if q and q.lower().strip() not in hay:
            continue
        items.append({
            "agencyId": a.id, "name": {"bn": a.name_bn, "en": a.name_en},
            "licenceNumber": row.data["licence_number"] if row else None, "licenceStatus": st,
            "district": {"bn": a.district_bn, "en": a.district_en}, "division": {"bn": a.division_bn, "en": a.division_en},
            "checks": s["checks"], "highRisk": s["highRisk"],
            "highRiskShare": (s["highRisk"] / s["checks"]) if s["checks"] else 0.0,
            "avgOverchargeBdt": (sum(s["over"]) / len(s["over"])) if s["over"] else None,
            "lastSeen": s["last"].isoformat() if s["last"] else None,
            "topSignal": s["signals"].most_common(1)[0][0] if s["signals"] else None, "demo": a.demo,
        })
    keys = {"highRisk": lambda r: r["highRisk"], "checks": lambda r: r["checks"],
            "highRiskShare": lambda r: r["highRiskShare"], "avgOverchargeBdt": lambda r: r["avgOverchargeBdt"] or 0,
            "lastSeen": lambda r: r["lastSeen"] or "", "name": lambda r: r["name"]["en"].lower()}
    items.sort(key=keys.get(sort, keys["highRisk"]), reverse=direction != "asc")
    total = len(items)
    start = (page - 1) * page_size
    return {"items": items[start:start + page_size], "total": total, "page": page, "pageSize": page_size}


@router.get("/agencies/{agency_id}")
def agency_detail(agency_id: str, _: User = Depends(require("agencies", "view")),
                  db: Session = Depends(get_db)) -> dict[str, Any]:
    a = db.get(Agency, agency_id)
    if not a:
        raise HTTPException(404, detail="not_found")
    row = _licence_rows(db).get(a.id)
    checks = list(db.scalars(select(Check).where(Check.agency_id == a.id, Check.status == "done")
                             .order_by(Check.created_at.desc())))
    phones = {h for c in checks for h in (c.phone_hashes or [])}
    templates = {c.template_hash for c in checks if c.template_hash}
    linked: Counter = Counter()
    for c in db.scalars(select(Check).where(Check.agency_id.is_not(None), Check.agency_id != a.id)):
        if phones & set(c.phone_hashes or []) or (c.template_hash and c.template_hash in templates):
            linked[c.agency_id] += 1
    names = {x.id: {"bn": x.name_bn, "en": x.name_en} for x in db.scalars(select(Agency))}
    signals = Counter(c.top_signal for c in checks if c.top_signal)
    over = [c.overcharge_bdt for c in checks if c.overcharge_bdt]
    return {
        "agencyId": a.id, "name": {"bn": a.name_bn, "en": a.name_en},
        "district": {"bn": a.district_bn, "en": a.district_en}, "division": {"bn": a.division_bn, "en": a.division_en},
        "licence": ({"number": row.data["licence_number"], "status": row.data["status"], "source": source_ref(row),
                     "rowVersion": row.version} if row else None),
        "stats": {"checks": len(checks), "highRisk": sum(c.verdict_state == "high_risk" for c in checks),
                  "avgOverchargeBdt": (sum(over) / len(over)) if over else None,
                  "maxOverchargeBdt": max(over) if over else None},
        "signals": [{"code": k, "count": v} for k, v in signals.most_common()],
        "linkedAgencies": [{"agencyId": k, "name": names.get(k), "sharedAds": v} for k, v in linked.most_common(8)],
        "sharedIdentifiers": {"phones": len(phones), "templates": len(templates)},
        "recentChecks": [{"checkId": c.id, "createdAt": c.created_at.isoformat(), "verdict": c.verdict_state,
                          "topSignal": c.top_signal, "country": c.country_code, "feeBdt": c.fee_bdt,
                          "overchargeBdt": c.overcharge_bdt, "seeded": c.seeded} for c in checks[:15]],
        "demo": a.demo,
    }


@router.get("/checks/{check_id}/evidence")
def evidence(check_id: str, request: Request, user: User = Depends(require("evidence", "view")),
             db: Session = Depends(get_db)) -> dict[str, Any]:
    c = db.get(Check, check_id)
    ev = db.get(EvidenceRecord, check_id)
    if not c or not ev:
        raise HTTPException(404, detail="not_found")
    audit.record(db, user, "evidence.view", "check", check_id, request=request)
    return {"checkId": c.id, "verdict": c.verdict_state, "createdAt": c.created_at.isoformat(),
            "seeded": c.seeded, "demo": c.demo, "appealStatus": c.appeal_status, "record": ev.record}


@router.get("/network")
def network(days: int = Query(84, ge=1, le=366), _: User = Depends(require("network", "view")),
            db: Session = Depends(get_db)) -> dict[str, Any]:
    """Ads with high-risk signals, linked when they share a phone number (keyed hash), the same
    agency (licence match, or the same agency name as written when there is no match), or a
    near-duplicate text (SimHash, embedding cosine or character n-grams: pipeline/cluster.py)."""
    checks = [c for c in _done_checks(db, utcnow() - timedelta(days=days)) if c.verdict_state == "high_risk"]
    names = {a.id: a for a in db.scalars(select(Agency))}
    lic = _licence_rows(db)
    records = {e.check_id: e.record for e in db.scalars(
        select(EvidenceRecord).where(EvidenceRecord.check_id.in_([c.id for c in checks])))} if checks else {}

    items = [cluster.Item(c.id, c.template_hash, c.embedding, c.embedding_model,
                          (records.get(c.id) or {}).get("input", {}).get("text") or "") for c in checks]
    group_of, link_counts = cluster.groups(items)

    def written_name(c: Check) -> str | None:
        f = ((records.get(c.id) or {}).get("extracted") or {}).get("agency_name") or {}
        v = f.get("value") if f.get("confidence", 0) >= 0.6 else None
        return norm(v) if isinstance(v, str) and len(norm(v)) >= 4 else None

    raw_names: dict[str, str] = {}
    for c in checks:
        n = written_name(c)
        if n and not c.agency_id:
            raw_names.setdefault(n, ((records.get(c.id) or {}).get("extracted") or {})["agency_name"]["value"])

    def entity(c: Check) -> str:
        if c.agency_id:
            return f"agency:{c.agency_id}"
        n = written_name(c)
        return f"agency-name:{n}" if n else f"ad:{c.id}"

    ident_members: dict[str, set[str]] = defaultdict(set)
    ident_ads: Counter = Counter()
    for c in checks:
        for h in c.phone_hashes or []:
            ident_members[f"phone:{h}"].add(entity(c))
            ident_ads[f"phone:{h}"] += 1
        k = f"template:{group_of[c.id]}"
        ident_members[k].add(entity(c))
        ident_ads[k] += 1
    shared = {k: v for k, v in ident_members.items() if len(v) >= 2}

    ad_counts = Counter(entity(c) for c in checks)
    nodes, edges, seen = [], [], set()
    phone_no, tmpl_no = 0, 0
    for ident, members in sorted(shared.items()):
        kind = ident.split(":")[0]
        if kind == "phone":
            phone_no += 1
            label = {"bn": f"ফোন #{phone_no}", "en": f"Phone #{phone_no}"}
        else:
            tmpl_no += 1
            label = {"bn": f"টেমপ্লেট #{tmpl_no}", "en": f"Template #{tmpl_no}"}
        nodes.append({"id": ident, "kind": kind, "label": label, "ads": ident_ads[ident]})
        for m in members:
            edges.append({"source": m, "target": ident})
            if m not in seen:
                seen.add(m)
                if m.startswith("agency-name:"):
                    written = raw_names.get(m.split(":", 1)[1], m.split(":", 1)[1])
                    nodes.append({"id": m, "kind": "agency", "label": {"bn": written, "en": written},
                                  "ads": ad_counts[m], "status": None, "matchedBy": "name_as_written"})
                elif m.startswith("agency:"):
                    a = names.get(m.split(":", 1)[1])
                    row = lic.get(a.id) if a else None
                    nodes.append({"id": m, "kind": "agency", "label": {"bn": a.name_bn, "en": a.name_en} if a else {"bn": m, "en": m},
                                  "ads": ad_counts[m], "status": row.data["status"] if row else None})
                else:
                    nodes.append({"id": m, "kind": "ad", "label": {"bn": "নামহীন বিজ্ঞাপন", "en": "Unnamed ad"},
                                  "ads": 1})

    # connected components for the list view
    parent: dict[str, str] = {n["id"]: n["id"] for n in nodes}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for e in edges:
        parent[find(e["source"])] = find(e["target"])
    groups: dict[str, list[dict]] = defaultdict(list)
    for n in nodes:
        groups[find(n["id"])].append(n)
    clusters = []
    for i, members in enumerate(sorted(groups.values(), key=lambda g: -sum(m["ads"] for m in g if m["kind"] in {"agency", "ad"}))):
        for m in members:
            m["cluster"] = i + 1
        clusters.append({"cluster": i + 1,
                         "agencies": [m["label"] for m in members if m["kind"] == "agency"],
                         "unnamedAds": sum(1 for m in members if m["kind"] == "ad"),
                         "phones": sum(1 for m in members if m["kind"] == "phone"),
                         "templates": sum(1 for m in members if m["kind"] == "template"),
                         "ads": sum(m["ads"] for m in members if m["kind"] in {"agency", "ad"})})
    return {"nodes": nodes, "edges": edges, "clusters": clusters, "periodDays": days,
            "demo": any(c.demo for c in checks), "textLinks": dict(link_counts),
            "thresholds": {"simhashMax": cluster.SIMHASH_MAX, "embeddingCosineMin": settings.cluster_embed_min,
                           "charNgramJaccardMin": settings.cluster_ngram_min}}


# ---------------------------------------------------------------- appeals
def _appeal_out(a: Appeal, c: Check | None, names: dict[str, Agency]) -> dict[str, Any]:
    ag = names.get(c.agency_id) if c and c.agency_id else None
    return {"id": a.id, "referenceCode": a.reference_code, "checkId": a.check_id, "reason": a.reason,
            "message": a.message, "status": a.status, "createdAt": a.created_at.isoformat(),
            "decidedBy": a.decided_by, "decidedAt": a.decided_at.isoformat() if a.decided_at else None,
            "decisionNote": a.decision_note, "demo": a.demo,
            "check": ({"verdict": c.verdict_state, "topSignal": c.top_signal, "country": c.country_code,
                       "agency": {"bn": ag.name_bn, "en": ag.name_en} if ag else None, "seeded": c.seeded}
                      if c else None)}


@router.get("/appeals")
def appeals(status: str = "open", _: User = Depends(require("appeals", "view")),
            db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    q = select(Appeal).order_by(Appeal.created_at.desc())
    if status in {"open", "upheld", "overturned"}:
        q = q.where(Appeal.status == status)
    names = {a.id: a for a in db.scalars(select(Agency))}
    return [_appeal_out(a, db.get(Check, a.check_id) if a.check_id else None, names) for a in db.scalars(q)]


class DecisionIn(BaseModel):
    decision: str
    note: str = Field(min_length=3, max_length=1000)


@router.post("/appeals/{appeal_id}/decision")
def decide_appeal(appeal_id: int, body: DecisionIn, request: Request,
                  user: User = Depends(require("appeals", "approve")), db: Session = Depends(get_db)) -> dict[str, Any]:
    if body.decision not in {"upheld", "overturned"}:
        raise HTTPException(422, detail="decision must be upheld or overturned")
    a = db.get(Appeal, appeal_id)
    if not a:
        raise HTTPException(404, detail="not_found")
    if a.status != "open":
        raise HTTPException(409, detail="already_decided")
    before = {"status": a.status}
    a.status, a.decided_by, a.decided_at, a.decision_note = body.decision, user.email, utcnow(), body.note.strip()
    c = db.get(Check, a.check_id) if a.check_id else None
    if c:
        c.appeal_status = body.decision
    db.commit()
    audit.record(db, user, "appeal.decide", "appeal", a.reference_code, before=before,
                 after={"status": a.status, "note": a.decision_note}, request=request)
    names = {x.id: x for x in db.scalars(select(Agency))}
    return _appeal_out(a, c, names)


# ---------------------------------------------------------------- exports
@router.get("/exports/aggregate.csv")
def export_aggregate(request: Request, days: int = Query(84, ge=1, le=366),
                     user: User = Depends(require("exports", "export")), db: Session = Depends(get_db)) -> Response:
    """Aggregated counts per agency. No check ids, no text, no worker data."""
    stats = _agency_stats(db, days)
    lic = _licence_rows(db)
    buf = io.StringIO()
    w = csv.writer(buf)
    demo = any(a.demo for a in db.scalars(select(Agency)))
    if demo:
        w.writerow(["# DEMO DATA: fictional agencies and generated history"])
    w.writerow(["agency_id", "agency_name", "licence_number", "licence_status", "district", "division",
                "checks", "high_risk", "high_risk_share", "avg_overcharge_bdt", "period_days"])
    for a in db.scalars(select(Agency).order_by(Agency.id)):
        s = stats.get(a.id)
        if not s:
            continue
        row = lic.get(a.id)
        w.writerow(safe_row([a.id, a.name_en, row.data["licence_number"] if row else "", row.data["status"] if row else "",
                    a.district_en, a.division_en, s["checks"], s["highRisk"],
                    f"{s['highRisk'] / s['checks']:.3f}" if s["checks"] else "",
                    f"{sum(s['over']) / len(s['over']):.0f}" if s["over"] else "", days]))
    audit.record(db, user, "export.aggregate", "export", f"agencies:{days}d", request=request)
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="jachaipath-agencies-{days}d.csv"'})
