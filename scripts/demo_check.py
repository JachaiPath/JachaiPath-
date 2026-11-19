"""make demo: send a sample offer image through the running stack, time it, save the audio.

    python scripts/demo_check.py [--url http://localhost:3000/api] [--image data/samples/images/social-post-sa.webp]

Prints the verdict, each signal and missing item with its reason, the model
calls (model, profile, latency, outcome) and the total time including the
Bangla audio. Standard library only.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def post_multipart(url: str, fields: dict[str, str], file: Path) -> dict:
    boundary = uuid.uuid4().hex
    body = b""
    for k, v in fields.items():
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    ctype = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    body += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{file.name}\"\r\n"
             f"Content-Type: {ctype}\r\n\r\n").encode() + file.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(url, data=body, method="POST",
                                 headers={"Content-Type": f"multipart/form-data; boundary={boundary}",
                                          "X-Device-Id": "demo-script"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def get_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.loads(r.read())


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://localhost:3000/api")
    ap.add_argument("--image", type=Path, default=ROOT / "data/samples/images/social-post-sa.webp")
    ap.add_argument("--lang", default="bn")
    ap.add_argument("--out", type=Path, default=ROOT / "demo-output")
    ap.add_argument("--health-only", action="store_true")
    args = ap.parse_args()

    health = get_json(f"{args.url}/health")
    print(f"profile {health.get('profile')}, worker {health.get('worker')}")
    for task, m in (health.get("models") or {}).items():
        print(f"  {task:10s} {m.get('implementation', '?'):22s} available={m.get('available')} {m.get('reason') or ''}")
    if args.health_only:
        return 0

    started = time.perf_counter()
    cid = post_multipart(f"{args.url}/v1/checks", {"consent": "true", "locale": args.lang}, args.image)["checkId"]
    while True:
        d = get_json(f"{args.url}/v1/checks/{cid}")
        if d["status"] in ("done", "failed"):
            break
        if time.perf_counter() - started > 300:
            print("timed out after 300 s")
            return 1
        time.sleep(0.5)
    t_verdict = time.perf_counter() - started
    if d["status"] != "done":
        print("check failed:", d.get("error"))
        return 1
    ev = d["evidence"]
    print(f"\ncheck {cid}: verdict = {ev['verdict']['state']}  ({t_verdict:.1f} s)")
    for s in ev["signals"]:
        print(f"  signal  {s['code']}: {s['reason'][args.lang]}")
    for m in ev["missing"]:
        print(f"  missing {m['code']}: {m['title'][args.lang]}")
    print("  read route:", ev["steps"][0]["card"].get("route"), "| extractor:", ev["engine"].get("extractor"))
    for c in ev["modelCalls"]:
        print(f"  model call {c['kind']:9s} {c['model'][:48]:48s} {c.get('profile', ''):4s} {c['latencyMs']:6d} ms  {c['outcome']}")

    args.out.mkdir(exist_ok=True)
    try:
        with urllib.request.urlopen(f"{args.url}/v1/checks/{cid}/audio?lang={args.lang}", timeout=300) as r:
            ext = ".mp3" if "mpeg" in r.headers.get("Content-Type", "") else ".wav"
            audio = args.out / f"verdict-{cid}{ext}"
            audio.write_bytes(r.read())
        total = time.perf_counter() - started
        print(f"\naudio saved: {audio} ({audio.stat().st_size // 1024} KB)")
    except urllib.error.HTTPError as e:
        total = time.perf_counter() - started
        body = json.loads(e.read() or b"{}")
        print(f"\nno audio ({e.code}): {body.get('message', {}).get('en', body)}")
    print(f"total time, upload to verdict + audio: {total:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
