"""Sliding-window rate limits stored in the database.

Shared by every API process and replica, and kept across restarts (they used to live in
one process's memory). Keys are keyed hashes of the device id and network address, so the
limiter never holds a raw address.

Each key counts hits in fixed windows; the estimate for the last `window_s` seconds is
    current window + previous window x (share of the previous window still inside it).
One atomic upsert per hit (INSERT ... ON CONFLICT ... RETURNING, PostgreSQL and SQLite).
A refused hit is taken back, so it does not extend the block.
"""
from __future__ import annotations

import time

from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from .db import engine
from .models import RateLimit

_T = RateLimit.__table__
MAX_WINDOW_S = 3600  # the longest window in use; the sweep keeps two of them


def _increment(conn, key: str, start: int) -> int:
    insert = pg_insert if conn.dialect.name == "postgresql" else sqlite_insert
    stmt = insert(_T).values(key=key, window_start=start, count=1)
    stmt = stmt.on_conflict_do_update(index_elements=[_T.c.key, _T.c.window_start],
                                      set_={"count": _T.c.count + 1}).returning(_T.c.count)
    return int(conn.execute(stmt).scalar_one())


def hit(key: str, limit: int, window_s: int) -> None:
    now = time.time()
    start = int(now // window_s) * window_s
    elapsed = now - start
    with engine.begin() as conn:
        current = _increment(conn, key, start)
        previous = conn.execute(select(_T.c.count).where(_T.c.key == key, _T.c.window_start == start - window_s)
                                ).scalar() or 0
        estimate = previous * (1 - elapsed / window_s) + current
        if estimate <= limit:
            return
        conn.execute(update(_T).where(_T.c.key == key, _T.c.window_start == start).values(count=_T.c.count - 1))
    retry = int(window_s - elapsed) + 1
    raise HTTPException(status_code=429, detail="rate_limited", headers={"Retry-After": str(retry)})


def sweep(now: float | None = None) -> int:
    """Remove windows that no estimate can use any more."""
    cutoff = int((now or time.time()) - 2 * MAX_WINDOW_S)
    with engine.begin() as conn:
        return conn.execute(delete(_T).where(_T.c.window_start < cutoff)).rowcount


def reset() -> None:
    with engine.begin() as conn:
        conn.execute(delete(_T))
