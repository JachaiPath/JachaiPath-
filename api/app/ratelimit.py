"""Sliding-window rate limits (in memory, per process).

Keys are keyed hashes of the device id and network address, so even the
limiter never holds a raw address. For several API processes, swap this for
a shared store (Redis) behind the same `hit` function.
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException

_lock = threading.Lock()
_hits: dict[str, deque[float]] = defaultdict(deque)


def hit(key: str, limit: int, window_s: int) -> None:
    now = time.monotonic()
    with _lock:
        q = _hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            retry = int(window_s - (now - q[0])) + 1
            raise HTTPException(status_code=429, detail="rate_limited", headers={"Retry-After": str(retry)})
        q.append(now)


def reset() -> None:
    with _lock:
        _hits.clear()
