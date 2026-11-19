"""Download every model a profile needs into MODELS_DIR, then check the files.

    python scripts/download_models.py --profile gpu|cpu|all [--skip-convert] [--check]
    make models                     (runs this inside the worker image)

For each model in app/ml/catalog.py:
1. confirm the repo exists on Hugging Face (and, if gated, that HF_TOKEN can
   read it). If it does not, that model is skipped and reported; nothing is
   substituted;
2. download only the files the app uses (allow-list);
3. check the required files exist and are not empty.
Then convert the Bangla Whisper model to CTranslate2 (float16) for
faster-whisper, and fetch EasyOCR's Bengali + English weights (cpu).

Exit code 0 = everything for the profile is present; 1 = something is
missing (see the summary). Re-running skips what is already there.
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import settings  # noqa: E402
from app.ml import catalog  # noqa: E402

TOKEN = os.environ.get("HF_TOKEN") or None


def human(n: float) -> str:
    return f"{n / 1e9:.2f} GB" if n >= 1e8 else f"{n / 1e6:.1f} MB"


def size(path: Path) -> int:
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file()) if path.exists() else 0


def check(spec: catalog.ModelSpec) -> list[str]:
    d = catalog.path(spec)
    return [f for f in spec.required if not (d / f).is_file() or (d / f).stat().st_size == 0]


def confirm_repo(spec: catalog.ModelSpec) -> str | None:
    """None if the repo exists and is readable; else the reason."""
    from huggingface_hub import HfApi
    from huggingface_hub.utils import GatedRepoError, RepositoryNotFoundError

    api = HfApi(token=TOKEN)
    try:
        info = api.model_info(spec.repo)
    except RepositoryNotFoundError:
        return f"{spec.repo} does not exist on Hugging Face (or is private)"
    except Exception as exc:  # noqa: BLE001 - offline, rate-limited, ...
        return f"could not reach Hugging Face for {spec.repo}: {type(exc).__name__}"
    if getattr(info, "gated", False):
        if not TOKEN:
            return f"{spec.repo} is gated: accept its terms on huggingface.co and set HF_TOKEN in .env"
        try:
            api.auth_check(spec.repo)
        except GatedRepoError:
            return f"{spec.repo} is gated and this HF_TOKEN has no access yet: accept the terms on its page"
        except Exception:  # noqa: BLE001 - older huggingface_hub without auth_check: try the download
            pass
    names = {s.rfilename for s in (info.siblings or [])}
    absent = [f for f in spec.files if f not in names]
    if absent:
        return f"{spec.repo} has no file(s) {', '.join(absent)}"
    return None


def fetch(spec: catalog.ModelSpec) -> str | None:
    from huggingface_hub import hf_hub_download, snapshot_download

    d = catalog.path(spec)
    d.mkdir(parents=True, exist_ok=True)
    try:
        if spec.files:
            for f in spec.files:
                hf_hub_download(spec.repo, f, local_dir=d, token=TOKEN)
        else:
            snapshot_download(spec.repo, local_dir=d, token=TOKEN, allow_patterns=catalog.SNAPSHOT_PATTERNS)
    except Exception as exc:  # noqa: BLE001
        return f"download failed: {type(exc).__name__}: {str(exc)[:200]}"
    return None


def convert_whisper() -> str | None:
    src, dst = catalog.path(catalog.WHISPER_HF), catalog.path(catalog.WHISPER_CT2)
    if not check(catalog.WHISPER_CT2):
        return None
    if check(catalog.WHISPER_HF):
        return "source Whisper model missing; cannot convert"
    tmp = dst.with_name(dst.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    copy = [f for f in ("tokenizer.json", "preprocessor_config.json", "processor_config.json") if (src / f).exists()]
    cmd = [sys.executable, "-m", "ctranslate2.converters.transformers", "--model", str(src), "--output_dir", str(tmp),
           "--quantization", "float16", "--copy_files", *copy]
    print("  converting Whisper to CTranslate2 (float16) ...", flush=True)
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        return "conversion failed: " + (p.stderr or p.stdout)[-400:]
    shutil.rmtree(dst, ignore_errors=True)
    tmp.rename(dst)
    return None


def fetch_easyocr() -> str | None:
    if not check(catalog.EASYOCR):
        return None
    try:
        import easyocr
    except ImportError:
        return "easyocr is not installed in this image (it is in the cpu worker image)"
    d = catalog.path(catalog.EASYOCR)
    d.mkdir(parents=True, exist_ok=True)
    try:
        easyocr.Reader(["bn", "en"], gpu=False, model_storage_directory=str(d), user_network_directory=str(d / "user_network"),
                       download_enabled=True, verbose=False)
    except Exception as exc:  # noqa: BLE001
        return f"EasyOCR download failed: {type(exc).__name__}: {str(exc)[:200]}"
    return None if not check(catalog.EASYOCR) else f"EasyOCR files still missing: {', '.join(check(catalog.EASYOCR))}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--profile", default=settings.model_profile, choices=["gpu", "cpu", "mock", "all"])
    ap.add_argument("--check", action="store_true", help="only check what is present")
    ap.add_argument("--skip-convert", action="store_true")
    args = ap.parse_args()
    profiles = ["gpu", "cpu"] if args.profile == "all" else [args.profile]
    print(f"MODELS_DIR = {settings.models_dir}; profile(s): {', '.join(profiles)}; HF_TOKEN {'set' if TOKEN else 'not set'}")
    if args.profile == "mock":
        print("mock profile: no models needed.")
        return 0
    specs = [s for s in catalog.ALL if any(p in s.profiles for p in profiles) and s not in (catalog.CLASSIFIER, catalog.WHISPER_CT2, catalog.EASYOCR)]
    report: list[tuple[str, str]] = []
    for spec in specs:
        if not check(spec):
            report.append((spec.key, f"ok ({human(size(catalog.path(spec)))})"))
            continue
        if args.check:
            report.append((spec.key, "MISSING: " + ", ".join(check(spec))))
            continue
        print(f"- {spec.repo} -> {catalog.path(spec)}  (~{spec.approx_gb} GB)", flush=True)
        why = confirm_repo(spec) or fetch(spec)
        missing = check(spec)
        report.append((spec.key, f"SKIPPED: {why}" if why else (f"MISSING after download: {', '.join(missing)}" if missing
                                                                  else f"ok ({human(size(catalog.path(spec)))})")))
    if not args.skip_convert:
        why = convert_whisper() if not args.check else (None if not check(catalog.WHISPER_CT2) else "not converted")
        report.append((catalog.WHISPER_CT2.key, f"FAILED: {why}" if why else f"ok ({human(size(catalog.path(catalog.WHISPER_CT2)))})"))
    if "cpu" in profiles:
        why = fetch_easyocr() if not args.check else (None if not check(catalog.EASYOCR) else "missing")
        report.append((catalog.EASYOCR.key, f"FAILED: {why}" if why else f"ok ({human(size(catalog.path(catalog.EASYOCR)))})"))
    clf = "trained" if not check(catalog.CLASSIFIER) else "not trained (add data/labelled/, run make train)"
    report.append((catalog.CLASSIFIER.key, clf))

    print("\nsummary")
    for key, status in report:
        print(f"  {key:44s} {status}")
    gated = [k for k, s in report if s.startswith("SKIPPED") and "gated" in s]
    bad = [k for k, s in report if not s.startswith(("ok", "trained", "not trained")) and k not in gated]
    if gated:
        print(f"\nwarning: {', '.join(gated)} skipped (gated, needs HF_TOKEN). The app still starts; "
              "that task serves cached clips only and reports 'unavailable' in /health.")
    if bad:
        print(f"\n{len(bad)} item(s) failed: {', '.join(bad)}. The app still starts; those tasks report 'unavailable' in /health.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
