"""The worker service: `python -m app.worker`.

Loads the resident models once (OCR, extraction, embeddings, classifier),
then claims and runs jobs. Writes a heartbeat with its model status, which
the API shows in /health. Stop with SIGTERM / Ctrl+C: the current job
finishes first.
"""
from __future__ import annotations

import logging
import signal
import threading
import time

from . import jobs
from .config import settings
from .db import migrate
from .ml import registry

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("jachaipath.worker")
IDLE_SLEEP_S = 0.4
HEARTBEAT_S = 10


def main() -> None:
    stop = threading.Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())
    wid = jobs.worker_id()
    migrate()  # safe next to the API: PostgreSQL advisory lock
    log.info("worker %s starting (profile=%s, models in %s)", wid, settings.model_profile, settings.models_dir)
    registry.preload()
    n = jobs.requeue_stale()
    if n:
        log.warning("re-queued or failed %d stale jobs", n)

    def beat() -> None:
        while not stop.is_set():
            try:
                jobs.write_heartbeat(wid, registry.health())
            except Exception as exc:  # noqa: BLE001
                log.warning("heartbeat failed: %s", exc)
            stop.wait(HEARTBEAT_S)

    threading.Thread(target=beat, daemon=True).start()
    log.info("worker ready")
    next_recovery = time.monotonic() + 60
    while not stop.is_set():
        if time.monotonic() >= next_recovery:
            jobs.requeue_stale()
            next_recovery = time.monotonic() + 60
        jid = jobs.claim(wid)
        if jid is None:
            stop.wait(IDLE_SLEEP_S)
            continue
        started = time.perf_counter()
        job = jobs.execute(jid)
        log.info("job %s %s %s in %d ms", jid, job.kind if job else "?", job.status if job else "missing",
                 int((time.perf_counter() - started) * 1000))
    log.info("worker stopped")


if __name__ == "__main__":
    main()
