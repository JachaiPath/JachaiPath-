"""Roles and permissions. Default is deny: anything not listed is refused.

This matrix is the single source of truth. It is copied into the
`permissions` table on start-up so the Super Admin page can show it, and the
frontend reads it from /v1/staff/auth/me to hide what a role cannot do.
API endpoints enforce it with `require(module, action)`.
"""
from __future__ import annotations

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .db import get_db
from .models import User
from .security import current_user

MODULES = ["dashboard", "agencies", "evidence", "network", "appeals", "exports",
           "rules", "users", "audit", "settings", "permissions"]
ACTIONS = ["view", "create", "edit", "delete", "approve", "export", "configure"]

ROLES = {
    "officer": "Reads the dashboard and evidence; exports aggregated reports.",
    "reviewer": "Everything an Officer can do, plus deciding appeals.",
    "data_admin": "Maintains rule tables. Every change is versioned and logged.",
    "super_admin": "Manages users, roles and settings; reads all audit logs.",
}

_officer = {
    "dashboard": {"view"},
    "agencies": {"view"},
    "evidence": {"view"},
    "network": {"view"},
    "appeals": {"view"},
    "exports": {"export"},
}

MATRIX: dict[str, dict[str, set[str]]] = {
    "officer": _officer,
    "reviewer": {**_officer, "appeals": {"view", "approve"}},
    "data_admin": {
        "dashboard": {"view"},
        "rules": {"view", "create", "edit", "delete"},
    },
    # Separation of duties: the Super Admin manages people and settings and can
    # read everything, but does not edit rule tables or decide appeals.
    "super_admin": {
        "dashboard": {"view"},
        "agencies": {"view"},
        "evidence": {"view"},
        "network": {"view"},
        "appeals": {"view"},
        "exports": {"export"},
        "rules": {"view"},
        "users": {"view", "create", "edit", "delete"},
        "audit": {"view", "export"},
        "settings": {"view", "configure"},
        "permissions": {"view"},
    },
}


def can(role: str | None, module: str, action: str) -> bool:
    return bool(role) and action in MATRIX.get(role, {}).get(module, set())


def permissions_for(role: str) -> dict[str, list[str]]:
    return {m: sorted(a) for m, a in MATRIX.get(role, {}).items()}


def require(module: str, action: str):
    """FastAPI dependency: 401 without a session, 403 without the permission."""

    def dep(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
        if not can(user.role, module, action):
            from .audit import record  # local import avoids a cycle

            record(db, user, "access.denied", module, f"{module}:{action}", request=request)
            raise HTTPException(status_code=403, detail="forbidden")
        return user

    return dep
