"""Prompt 3: each role reaches only its permitted routes; default deny."""
import pytest

from app.rbac import MATRIX, can

from .conftest import PASSWORDS, login

# (method, path, module, action, json body)
ENDPOINTS = [
    ("GET", "/v1/staff/dashboard/kpis", "dashboard", "view", None),
    ("GET", "/v1/staff/dashboard/trend", "dashboard", "view", None),
    ("GET", "/v1/staff/dashboard/districts", "dashboard", "view", None),
    ("GET", "/v1/staff/agencies", "agencies", "view", None),
    ("GET", "/v1/staff/agencies/AG-002", "agencies", "view", None),
    ("GET", "/v1/staff/network", "network", "view", None),
    ("GET", "/v1/staff/appeals", "appeals", "view", None),
    ("GET", "/v1/staff/exports/aggregate.csv", "exports", "export", None),
    ("GET", "/v1/admin/rules", "rules", "view", None),
    ("GET", "/v1/admin/rules/route_rules", "rules", "view", None),
    ("GET", "/v1/admin/users", "users", "view", None),
    ("GET", "/v1/admin/audit", "audit", "view", None),
    ("GET", "/v1/admin/audit/export.csv", "audit", "export", None),
    ("GET", "/v1/admin/permissions", "permissions", "view", None),
    ("GET", "/v1/admin/settings", "settings", "view", None),
]
ROLES = list(MATRIX)


def test_anonymous_is_rejected_everywhere(client):
    client.cookies.clear()
    for method, path, *_ in ENDPOINTS:
        assert client.request(method, path).status_code == 401, path


@pytest.mark.parametrize("role", ROLES)
def test_role_matrix(client, role):
    login(client, role)
    for method, path, module, action, body in ENDPOINTS:
        r = client.request(method, path, json=body)
        expected = 200 if can(role, module, action) else 403
        assert r.status_code == expected, (role, path, r.status_code)
    client.cookies.clear()


def test_write_actions_need_the_right_role(client):
    appeal_id = None
    login(client, "officer")
    appeals = client.get("/v1/staff/appeals").json()
    appeal_id = appeals[0]["id"]
    assert client.post(f"/v1/staff/appeals/{appeal_id}/decision",
                       json={"decision": "upheld", "note": "checked"}).status_code == 403
    assert client.post("/v1/admin/users", json={"email": "x@demo.jachaipath.test", "displayName": "X",
                                                "role": "officer", "password": "Long-enough-pass-123"}).status_code == 403
    login(client, "super_admin")  # separation of duties: no rule edits
    assert client.post("/v1/admin/rules/route_rules", json={}).status_code in (403, 422)
    r = client.post("/v1/admin/rules/route_rules", json={
        "rowKey": "RR-X", "data": {}, "changeNote": "x x x",
        "source": {"sourceNameBn": "ক খ", "sourceNameEn": "a b", "sourceDate": "2026-01-01"}})
    assert r.status_code == 403
    login(client, "reviewer")
    r = client.post(f"/v1/staff/appeals/{appeal_id}/decision", json={"decision": "upheld", "note": "Evidence checked"})
    assert r.status_code == 200 and r.json()["status"] == "upheld"
    client.cookies.clear()


def test_denied_access_is_audited(client):
    login(client, "officer")
    client.get("/v1/admin/users")
    login(client, "super_admin")
    items = client.get("/v1/admin/audit", params={"action": "access.denied"}).json()["items"]
    assert any(i["actorEmail"] == PASSWORDS["officer"][0] for i in items)
    client.cookies.clear()


def test_bad_password_and_weak_password(client):
    client.cookies.clear()
    r = client.post("/v1/staff/auth/login", json={"email": PASSWORDS["officer"][0], "password": "wrong-password-1"})
    assert r.status_code == 401
    login(client, "super_admin")
    r = client.post("/v1/admin/users", json={"email": "weak@demo.jachaipath.test", "displayName": "Weak",
                                             "role": "officer", "password": "short1"})
    assert r.status_code == 422
    client.cookies.clear()


def test_deactivated_user_loses_access_immediately(client):
    login(client, "super_admin")
    r = client.post("/v1/admin/users", json={"email": "temp@demo.jachaipath.test", "displayName": "Temp Officer",
                                             "role": "officer", "password": "Sundarban-Tiger-2026"})
    uid = r.json()["id"]
    client.cookies.clear()
    r = client.post("/v1/staff/auth/login", json={"email": "temp@demo.jachaipath.test", "password": "Sundarban-Tiger-2026"})
    token = r.cookies.get("jp_session") or client.cookies.get("jp_session")
    assert client.get("/v1/staff/auth/me").status_code == 200
    login(client, "super_admin")
    assert client.patch(f"/v1/admin/users/{uid}", json={"active": False}).status_code == 200
    client.cookies.clear()
    client.cookies.set("jp_session", token)
    assert client.get("/v1/staff/auth/me").status_code == 401
    client.cookies.clear()


def test_otp_and_password_reset_flow(client):
    from app.config import settings

    login(client, "super_admin")
    assert client.put("/v1/admin/settings", json={"otpRequired": True}).status_code == 200
    client.cookies.clear()
    email, pw = PASSWORDS["officer"]
    r = client.post("/v1/staff/auth/login", json={"email": email, "password": pw}).json()
    assert r["otpRequired"] is True
    mail = sorted(settings.outbox_dir.glob("*"))[-1].read_text(encoding="utf-8")
    code = mail.split("code is ")[1][:6]
    assert client.post("/v1/staff/auth/otp", json={"challengeId": r["challengeId"], "code": "000000"}).status_code in (200, 401)
    client.cookies.clear()
    r = client.post("/v1/staff/auth/login", json={"email": email, "password": pw}).json()
    mail = sorted(settings.outbox_dir.glob("*"))[-1].read_text(encoding="utf-8")
    code = mail.split("code is ")[1][:6]
    assert client.post("/v1/staff/auth/otp", json={"challengeId": r["challengeId"], "code": code}).status_code == 200
    login_admin = login(client, "super_admin")  # OTP is on, so use the outbox again
    client.cookies.clear()
    r = client.post("/v1/staff/auth/login", json={"email": PASSWORDS["super_admin"][0], "password": PASSWORDS["super_admin"][1]}).json()
    code = sorted(settings.outbox_dir.glob("*"))[-1].read_text(encoding="utf-8").split("code is ")[1][:6]
    client.post("/v1/staff/auth/otp", json={"challengeId": r["challengeId"], "code": code})
    assert client.put("/v1/admin/settings", json={"otpRequired": False}).status_code == 200
    del login_admin

    client.cookies.clear()
    r = client.post("/v1/staff/auth/password-reset/request", json={"email": "reviewer@demo.jachaipath.test"}).json()
    mail = sorted(settings.outbox_dir.glob("*"))[-1].read_text(encoding="utf-8")
    code = mail.split("Reset code: ")[1][:6]
    r2 = client.post("/v1/staff/auth/password-reset/confirm",
                     json={"challengeId": r["challengeId"], "code": code, "newPassword": "Teesta-Barrage-2026"})
    assert r2.status_code == 200
    assert client.post("/v1/staff/auth/login", json={"email": "reviewer@demo.jachaipath.test",
                                                     "password": "Teesta-Barrage-2026"}).status_code == 200
    PASSWORDS["reviewer"] = ("reviewer@demo.jachaipath.test", "Teesta-Barrage-2026")
    client.cookies.clear()
