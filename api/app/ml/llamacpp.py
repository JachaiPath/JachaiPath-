"""Minimal client for the llama.cpp server (OpenAI-compatible endpoints).

The server runs as its own container (`llm` in docker-compose) and keeps
its model loaded. This module never starts or stops it.
"""
from __future__ import annotations

import time
from functools import lru_cache
from typing import Any

import httpx

from ..config import settings

DEFAULT_URL = "http://127.0.0.1:8080"
_status: dict[str, Any] = {"at": 0.0, "ok": False, "reason": "not checked", "props": {}}


def base_url() -> str:
    return (settings.llm_url or DEFAULT_URL).rstrip("/")


def status(max_age_s: float = 15.0) -> tuple[bool, str, dict[str, Any]]:
    """(reachable and model loaded?, reason, server props). Cached for a few seconds; never raises."""
    now = time.monotonic()
    if now - _status["at"] < max_age_s:
        return _status["ok"], _status["reason"], _status["props"]
    ok, reason, props = False, "", {}
    try:
        r = httpx.get(f"{base_url()}/health", timeout=3)
        if r.status_code == 200:
            ok = True
            try:
                props = httpx.get(f"{base_url()}/props", timeout=3).json()
            except Exception:  # noqa: BLE001 - props are informational only
                props = {}
        else:  # 503 = still loading the model
            reason = f"llama.cpp server not ready (HTTP {r.status_code})"
    except httpx.HTTPError as exc:
        reason = f"llama.cpp server unreachable at {base_url()} ({type(exc).__name__})"
    _status.update(at=now, ok=ok, reason=reason, props=props)
    return ok, reason, props


def has_vision() -> bool:
    ok, _, props = status()
    mods = props.get("modalities") or {}
    return ok and bool(mods.get("vision"))


@lru_cache(maxsize=1)
def _client() -> httpx.Client:
    return httpx.Client(timeout=settings.llm_timeout_s)


def chat(messages: list[dict[str, Any]], *, schema: dict | None = None, max_tokens: int = 512) -> str:
    """One chat completion at temperature 0. Raises httpx errors to the caller (adapters turn them into outcomes)."""
    body: dict[str, Any] = {
        "messages": messages, "temperature": 0, "top_p": 1, "max_tokens": max_tokens, "stream": False,
        # Qwen3.5 thinks by default; extraction and transcription need the answer only.
        "chat_template_kwargs": {"enable_thinking": False},
    }
    if schema is not None:
        body["response_format"] = {"type": "json_schema", "json_schema": {"name": "fields", "strict": True, "schema": schema}}
    r = _client().post(f"{base_url()}/v1/chat/completions", json=body)
    r.raise_for_status()
    return r.json()["choices"][0]["message"].get("content") or ""


def build_label() -> str:
    _, _, props = status()
    return str(props.get("build_info") or "llama.cpp")
