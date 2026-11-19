"""Deterministic decision tools. Each returns a StepResult with:
- outcome: ok | warning | missing
- signals: high-risk signals (each with a reason and the rule that fired)
- missing: what could not be read or matched, and what the worker can do
- notes: information that does not change the verdict
- card: data for the evidence card shown to the worker
- sources / rules: every rule-table row the decision relied on

The decision tables these implement are written out in docs/RULES.md.
"""
from __future__ import annotations

import difflib
from dataclasses import dataclass, field
from typing import Any

from ..countries import Country
from ..models import RuleRow
from ..rules_store import Snapshot, rule_ref, source_ref, usable_for_ok
from . import messages as M
from .extract import Extraction
from .text import nfc, norm


@dataclass
class StepResult:
    step: str
    outcome: str = "ok"
    signals: list[dict] = field(default_factory=list)
    missing: list[dict] = field(default_factory=list)
    notes: list[dict] = field(default_factory=list)
    card: dict[str, Any] = field(default_factory=dict)
    sources: list[dict] = field(default_factory=list)
    rules: list[dict] = field(default_factory=list)

    def use(self, row: RuleRow, rule_id: str | None = None) -> dict:
        src = source_ref(row)
        if src["id"] not in {s["id"] for s in self.sources}:
            self.sources.append(src)
        ref = rule_ref(row, rule_id)
        self.rules.append(ref)
        return ref

    def flag(self, signal: dict, row: RuleRow | None = None, rule_id: str | None = None) -> None:
        if row is not None:
            signal = {**signal, "rule": self.use(row, rule_id), "source": source_ref(row)}
        self.signals.append(signal)
        self.outcome = "warning"

    def need(self, item: dict) -> None:
        self.missing.append(item)
        if self.outcome == "ok":
            self.outcome = "missing"

    def to_record(self) -> dict[str, Any]:
        return {"step": self.step, "outcome": self.outcome, "signals": self.signals, "missing": self.missing,
                "notes": self.notes, "card": self.card, "sources": self.sources, "rules": self.rules}


def _same_agency(found: str, row: dict) -> float:
    f = norm(found).removesuffix(" ltd.").removesuffix(" ltd")
    return max(difflib.SequenceMatcher(None, f, norm(row[k]).removesuffix(" ltd.").removesuffix(" ltd")).ratio()
               for k in ("name_en", "name_bn"))


# ---------------------------------------------------------------- licence
_OCR_SAME = str.maketrans({"O": "0", "D": "0", "Q": "0", "I": "1", "L": "1", "7": "1", "S": "5", "B": "8", "G": "6", "Z": "2"})
NEAR_MIN_SCORE = 0.75


def _edit_distance(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def near_licences(found: str, numbers: list[str]) -> list[tuple[str, float]]:
    """Listed numbers within one edit of `found`, after mapping look-alike characters
    (0/O/D, 1/I/l/7, 5/S, 8/B, 6/G, 2/Z). -> [(number, match score 0..1)], best first."""
    def key(x: str) -> str:
        return x.upper().removeprefix("RL-").translate(_OCR_SAME)

    k = key(found)
    out = []
    for n in numbers:
        d = _edit_distance(k, key(n))
        if d <= 1:  # d == 0: differs only by look-alike characters
            score = 0.95 if d == 0 else 1 - d / max(len(k), 1)
            out.append((n, round(max(0.0, score), 3)))
    return sorted(out, key=lambda x: -x[1])


def licence_lookup(ex: Extraction, snap: Snapshot) -> StepResult:
    """Decision table L (docs/RULES.md): exact licence number match first, then name."""
    res = StepResult("check_licence")
    rows = snap.rows.get("licence_snapshot", [])
    by_number = {r.data["licence_number"].upper(): r for r in rows}
    lic_raw = ex.fields.get("licence_number")
    lic = ex.get("licence_number")
    name = ex.get("agency_name")
    res.card = {"foundLicence": lic.value if lic else None, "foundName": name.value if name else None,
                "match": None, "method": None, "confidence": None}

    if lic_raw and not lic:  # L5: present but unreadable
        res.need(M.missing("licence_unclear"))
        return res

    if lic:
        row = by_number.get(lic.value.upper())
        near = near_licences(lic.value, list(by_number)) if row is None and ex.source_quality < 1.0 else []
        near = [(n, sc) for n, sc in near if sc >= NEAR_MIN_SCORE]
        if row is None and near:  # L3b: OCR read is one character off a listed number -> never high-risk
            res.card.update({"method": "licence_fuzzy", "confidence": round(lic.confidence, 2), "nearMatches": [
                {"licenceNumber": n, "score": sc, "name": {"bn": by_number[n].data["name_bn"], "en": by_number[n].data["name_en"]},
                 "status": by_number[n].data["status"], "statusLabel": M.STATUS[by_number[n].data["status"]]}
                for n, sc in near[:3]]})
            res.rules.append({"table": "licence_snapshot", "ruleId": "L3b-near-match",
                              "tableVersion": snap.versions.get("licence_snapshot")})
            res.need(M.missing("licence_near_match"))
            return res
        if row is None:  # L3 / L4
            if lic.confidence >= 0.8:
                res.flag(M.sig_licence_not_found(lic.value))
                res.card["method"] = "licence_number"
                res.rules.append({"table": "licence_snapshot", "ruleId": "L3-not-found",
                                  "tableVersion": snap.versions.get("licence_snapshot")})
                if rows:  # the absence was checked against this snapshot
                    src = source_ref(rows[0])
                    src = {**src, "id": "licence_snapshot:*"}
                    res.sources.append(src)
                    res.signals[-1]["source"] = src
            else:
                res.need(M.missing("licence_unclear"))
            return res

        d = row.data
        res.card.update({"match": {"agencyId": d["agency_id"], "name": {"bn": d["name_bn"], "en": d["name_en"]},
                                   "licenceNumber": d["licence_number"], "status": d["status"],
                                   "statusLabel": M.STATUS[d["status"]], "district": d["district"]},
                         "method": "licence_number", "confidence": round(lic.confidence, 2)})
        if name and _same_agency(name.value, d) < 0.75:  # L2: licence borrowed from another agency
            res.flag(M.sig_licence_name_mismatch(lic.value, {"bn": d["name_bn"], "en": d["name_en"]}, name.value),
                     row, "L2-name-mismatch")
            return res
        if d["status"] != "active":  # L1b
            res.flag(M.sig_licence_not_active(lic.value, d["status"]), row, "L1b-not-active")
            return res
        res.use(row, "L1a-active")  # L1a
        if not usable_for_ok(row):
            res.need(M.missing("licence_source_unverified"))
        return res

    if name:  # L6: no licence number, name only -> never enough for a decision
        best = max(rows, key=lambda r: _same_agency(name.value, r.data), default=None)
        if best is not None and _same_agency(name.value, best.data) >= 0.85:
            d = best.data
            res.notes.append(M.note_name_only({"bn": d["name_bn"], "en": d["name_en"]}, d["status"]))
            res.card.update({"method": "name_only", "confidence": round(_same_agency(name.value, d), 2)})
    res.need(M.missing("licence_missing"))  # L6 / L7
    return res


# ---------------------------------------------------------------- cost
def cost_check(ex: Extraction, snap: Snapshot, countries: dict[str, Country]) -> StepResult:
    """Decision table C: fee against the legal ceiling for the destination."""
    res = StepResult("check_cost")
    cf = ex.get("country")
    fee_f = ex.get("fee_bdt")
    sal = ex.get("salary")
    country = countries.get(cf.value) if cf else None
    res.card = {"country": country.code if country else None, "countryName": country.name if country else None,
                "feeBdt": fee_f.value if fee_f else None, "ceilingBdt": None, "overchargeBdt": None,
                "multiple": None, "salary": sal.value if sal else None, "salaryBdt": None,
                "exchangeRate": None, "monthsToRecoverFee": None, "monthsToRecoverCeiling": None}

    if country is None:
        res.need(M.missing("country_missing"))
        return res

    ceiling_row = snap.by_key("cost_ceilings").get(country.code)
    ceiling = float(ceiling_row.data["amount_bdt"]) if ceiling_row else None
    res.card["ceilingBdt"] = ceiling
    if ceiling_row:
        res.card["ceilingSource"] = source_ref(ceiling_row)

    # months of wages (needs salary + exchange rate; the rate's verified flag is shown on the card)
    if sal and sal.value.get("currency"):
        rate_row = snap.by_key("exchange_rates").get(sal.value["currency"])
        if rate_row:
            rate = float(rate_row.data["bdt_per_unit"])
            monthly = sal.value["amount"] * rate
            res.use(rate_row, "W1-exchange")
            res.card.update({"exchangeRate": {"currency": sal.value["currency"], "bdtPerUnit": rate,
                                              "source": source_ref(rate_row)},
                             "salaryBdt": round(monthly)})
            if monthly > 0:
                if fee_f:
                    res.card["monthsToRecoverFee"] = round(fee_f.value / monthly, 1)
                if ceiling:
                    res.card["monthsToRecoverCeiling"] = round(ceiling / monthly, 1)

    if fee_f is None:
        res.need(M.missing("fee_missing"))
        return res
    if ceiling_row is None:
        res.need(M.missing("ceiling_missing", country=country.name))
        return res

    fee = float(fee_f.value)
    if fee > ceiling:  # C2: a warning even when the ceiling is unverified (shown as unverified)
        res.card.update({"overchargeBdt": fee - ceiling, "multiple": round(fee / ceiling, 2)})
        res.flag(M.sig_cost_above(fee, ceiling, country.name), ceiling_row, "C2-above-ceiling")
        return res
    res.use(ceiling_row, "C1-within-ceiling")  # C1
    res.card.update({"overchargeBdt": 0.0, "multiple": round(fee / ceiling, 2)})
    if not usable_for_ok(ceiling_row):  # C3: within an unverified limit -> cannot say Verified
        res.need(M.missing("ceiling_unverified", country=country.name))
    return res


# ---------------------------------------------------------------- route
def route_check(text: str, snap: Snapshot) -> StepResult:
    """Decision table R: any matching route rule is a high-risk signal."""
    res = StepResult("check_route")
    hay = norm(text)
    hits = []
    for row in snap.rows.get("route_rules", []):
        matched = [p for p in row.data["patterns"] if norm(p) in hay]
        if not matched:
            continue
        hits.append({"ruleId": row.row_key, "title": row.data["title"], "matched": matched})
        sig = {"code": f"route:{row.row_key}", "severity": row.data["severity"], "title": row.data["title"],
               "reason": row.data["reason"], "matched": matched}
        if row.data["severity"] == "high":
            res.flag(sig, row)
        else:
            res.use(row)
            res.notes.append(sig)
    res.card = {"hits": hits, "rulesChecked": len(snap.rows.get("route_rules", [])),
                "tableVersion": snap.versions.get("route_rules")}
    return res


# ---------------------------------------------------------------- wording
def wording_signal_score(text: str, snap: Snapshot, clf: Any = None) -> StepResult:
    """Decision table T: weighted wording patterns. High band = high-risk signal;
    medium band = a note only. Each pattern group counts once.
    T4: the trained wording classifier (`clf`, an ml.base.ClassifierScore) can lift a
    *medium* band to high, and only when its saved held-out precision cleared the floor
    (clf.usable). It can never create a signal from a low band on its own."""
    res = StepResult("check_wording")
    hay = norm(text)
    rows = snap.rows.get("text_signals", [])
    thresholds = rows[0].data.get("thresholds", {"medium": 2, "high": 5}) if rows else {"medium": 2, "high": 5}
    score, phrases, titles, matched_rows = 0, [], [], []
    for row in rows:
        found = [p for p in row.data["patterns"] if norm(p) in hay]
        if found:
            score += int(row.data["weight"])
            phrases.extend(nfc(p) for p in found)
            titles.append(row.data["title"])
            matched_rows.append(row)
    band = "high" if score >= thresholds["high"] else "medium" if score >= thresholds["medium"] else "low"
    lifted = False
    if (clf is not None and band == "medium" and clf.usable and clf.probability is not None
            and clf.threshold is not None and clf.probability >= clf.threshold):
        band, lifted = "high", True
    res.card = {"score": score, "band": band, "thresholds": thresholds, "phrases": phrases,
                "groups": [{"ruleId": r.row_key, "title": r.data["title"], "weight": r.data["weight"]} for r in matched_rows],
                "method": "rules+classifier" if lifted else "rules",
                "classifier": None if clf is None or clf.probability is None else {
                    "probability": clf.probability, "threshold": clf.threshold, "usable": clf.usable,
                    "heldOut": clf.metrics, "liftedBand": lifted}}
    for r in matched_rows:
        res.use(r)
    if band == "high":
        sig = M.sig_wording(phrases, titles)
        sig["rule"] = {"table": "text_signals", "ruleId": "T4-classifier-lift" if lifted else "T1-high-band", "rowVersion": None}
        sig["source"] = source_ref(matched_rows[0])
        res.signals.append(sig)
        res.outcome = "warning"
    elif band == "medium":
        res.notes.append(M.note_wording_medium(phrases))
    return res
