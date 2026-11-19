"""Fill the TTS cache with every fixed sentence the app can speak.

    python scripts/build_tts_cache.py [--langs bn,en] [--dry-run]
    make tts-cache

Sentences: verdict headlines, every missing-item title and action, every
signal title (including route rules from the live rule tables), the
country-specific cost-limit lines, spoken option numbers, and every coach
question with its options and explanation (pipeline/speech.py).

Needs the gpu profile (indic-parler-tts) to synthesise. On cpu it only
reports which clips are missing. Existing clips are kept.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import settings  # noqa: E402
from app.countries import all_countries  # noqa: E402
from app.db import SessionLocal, migrate  # noqa: E402
from app.ml import registry  # noqa: E402
from app.pipeline.speech import all_fixed_sentences  # noqa: E402
from app.rules_store import snapshot  # noqa: E402
from app.seed import seed_all  # noqa: E402

BATCH = 64  # one TTS model load per batch


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--langs", default="bn")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    langs = tuple(l for l in args.langs.split(",") if l in ("bn", "en"))

    migrate()
    db = SessionLocal()
    try:
        seed_all(db)  # no-op on a seeded database
        snap = snapshot(db)
        coach = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((settings.data_dir / "coach").glob("*.json"))]
        todo = all_fixed_sentences(snap.rows, all_countries(), coach, langs)
    finally:
        db.close()
    tts = registry.tts()
    have = [s for s in todo if tts.cached(*s)]
    missing = [s for s in todo if not tts.cached(*s)]
    print(f"profile {settings.model_profile}, TTS {tts.name} ({tts.model_id}); sentences {len(todo)}, "
          f"cached {len(have)}, missing {len(missing)}")
    if args.dry_run or not missing:
        return 0
    ok, reason = tts.available()
    if not tts.can_synthesize or not ok:
        print(f"cannot synthesise here: {reason or 'this profile serves the cache only'}. "
              f"Build the cache on the gpu profile (make tts-cache), then copy {tts.cache_dir()}.")
        return 2
    started, made, failed = time.perf_counter(), 0, []
    for i in range(0, len(missing), BATCH):
        part = missing[i:i + BATCH]
        clips = tts.clips(part)
        made += sum(1 for c in clips if c.path)
        failed += [c.text for c in clips if not c.path]
        print(f"  {min(i + BATCH, len(missing))}/{len(missing)} done ({made} made, {len(failed)} failed, "
              f"{int(time.perf_counter() - started)} s)", flush=True)
    for t in failed[:10]:
        print("  FAILED:", t[:80])
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
