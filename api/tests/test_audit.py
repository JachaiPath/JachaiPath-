"""Prompt 3: audit log is append-only, hash-chained, and records before/after."""
import pytest
from sqlalchemy import text

from app.db import engine

from .conftest import login


def test_rule_edit_is_versioned_and_audited(client):
    login(client, "data_admin")
    rows = client.get("/v1/admin/rules/text_signals").json()
    row = next(r for r in rows["rows"] if r["rowKey"] == "TS-SECRECY")
    v_before = rows["version"]
    data = {**row["data"], "weight": 2}
    src = row["source"]
    r = client.put("/v1/admin/rules/text_signals/TS-SECRECY", json={
        "data": data, "changeNote": "lower secrecy weight for testing",
        "source": {"sourceNameBn": src["name"]["bn"], "sourceNameEn": src["name"]["en"],
                   "sourceDate": src["sourceDate"], "verified": False, "demo": True}})
    assert r.status_code == 200 and r.json()["version"] == row["version"] + 1
    assert client.get("/v1/admin/rules/text_signals").json()["version"] == v_before + 1
    history = client.get("/v1/admin/rules/text_signals/TS-SECRECY/history").json()
    assert [h["version"] for h in history][:2] == [row["version"] + 1, row["version"]]
    # restore
    client.put("/v1/admin/rules/text_signals/TS-SECRECY", json={
        "data": row["data"], "changeNote": "restore weight",
        "source": {"sourceNameBn": src["name"]["bn"], "sourceNameEn": src["name"]["en"],
                   "sourceDate": src["sourceDate"], "verified": False, "demo": True}})

    login(client, "super_admin")
    items = client.get("/v1/admin/audit", params={"action": "rules.update", "entity": "text_signals"}).json()["items"]
    entry = next(i for i in items if i["entityId"] == "TS-SECRECY" and i["after"]["data"]["weight"] == 2)
    assert entry["before"]["data"]["weight"] == row["data"]["weight"]
    assert entry["actorRole"] == "data_admin"
    client.cookies.clear()


def test_invalid_rule_rows_are_refused(client):
    login(client, "data_admin")
    r = client.post("/v1/admin/rules/licence_snapshot", json={
        "rowKey": "AG-999", "data": {"agency_id": "AG-999", "name_en": "X", "name_bn": "এক্স",
                                     "licence_number": "RL-D9999", "status": "maybe"},
        "changeNote": "bad status", "source": {"sourceNameBn": "ক খ", "sourceNameEn": "a b", "sourceDate": "2026-01-01"}})
    assert r.status_code == 422
    client.cookies.clear()


def test_audit_log_cannot_be_changed(client):
    login(client, "super_admin")
    assert client.get("/v1/admin/audit/verify").json()["intact"] is True
    with pytest.raises(Exception):
        with engine.begin() as conn:
            conn.execute(text("UPDATE audit_log SET action = 'tampered' WHERE id = 1"))
    with pytest.raises(Exception):
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM audit_log"))
    assert client.get("/v1/admin/audit/verify").json()["intact"] is True
    client.cookies.clear()


def test_staff_actions_are_audited(client):
    login(client, "officer")
    client.get("/v1/staff/exports/aggregate.csv")
    login(client, "super_admin")
    actions = {i["action"] for i in client.get("/v1/admin/audit", params={"pageSize": 200}).json()["items"]}
    assert {"auth.login", "export.aggregate"} <= actions
    client.cookies.clear()
