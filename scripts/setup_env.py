"""make setup: create .env from .env.example and fill in generated secrets.

Never prints a secret. Keeps every value already in .env. Standard library only.
"""
from __future__ import annotations

import re
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GENERATED = {"JP_SECRET_KEY": lambda: secrets.token_urlsafe(48), "POSTGRES_PASSWORD": lambda: secrets.token_urlsafe(24)}


def main() -> int:
    example = (ROOT / ".env.example").read_text(encoding="utf-8")
    env_path = ROOT / ".env"
    current = env_path.read_text(encoding="utf-8") if env_path.exists() else ""
    values = dict(re.findall(r"^([A-Z0-9_]+)=(.*)$", current, re.M))
    out, added = [], []
    for line in example.splitlines():
        m = re.match(r"^([A-Z0-9_]+)=(.*)$", line)
        if not m:
            out.append(line)
            continue
        key, default = m.groups()
        val = values.pop(key, None)
        if not val and key in GENERATED:
            val = GENERATED[key]()
            added.append(key)
        out.append(f"{key}={val if val is not None else default}")
    for key, val in values.items():  # keep anything the user added that the example doesn't have
        out.append(f"{key}={val}")
    env_path.write_text("\n".join(out) + "\n", encoding="utf-8")
    final = dict(re.findall(r"^([A-Z0-9_]+)=(.*)$", env_path.read_text(encoding="utf-8"), re.M))
    models = Path(final.get("MODELS_DIR") or ROOT / "models")
    if not models.is_absolute():
        models = ROOT / models
    models.mkdir(parents=True, exist_ok=True)
    print(f".env ready ({'generated ' + ', '.join(added) if added else 'existing secrets kept'}).")
    print(f"MODEL_PROFILE={final.get('MODEL_PROFILE', 'cpu')}  MODELS_DIR={models}")
    if not final.get("HF_TOKEN"):
        print("HF_TOKEN is empty: the gated Bangla TTS model (ai4bharat/indic-parler-tts) will be skipped. "
              "Accept its terms on huggingface.co, then put a read token in .env.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
