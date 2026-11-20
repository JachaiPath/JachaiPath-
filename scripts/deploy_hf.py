"""Publish the committed project as a Hugging Face Docker Space.

    python scripts/deploy_hf.py --static [--space jachaipath]   free static Space: rules run in the browser
    python scripts/deploy_hf.py [--space jachaipath] [--private]  Docker Space (needs Hugging Face PRO)

Uses the Hugging Face login already on this machine (`hf auth login`). Only files tracked by git
at HEAD are uploaded (never .env, models, var/ or ignored folders), plus deploy/huggingface/Dockerfile
as the Space's Dockerfile and deploy/huggingface/README.md as its README (the project README is kept
as PROJECT_README.md). Requires a clean working tree so what is deployed is a known commit.
"""
from __future__ import annotations

import argparse
import io
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--space", default="jachaipath")
    ap.add_argument("--private", action="store_true")
    ap.add_argument("--static", action="store_true", help="free static Space (deploy/static-space)")
    args = ap.parse_args()
    try:
        from huggingface_hub import HfApi
    except ImportError:
        sys.exit("huggingface_hub is not installed for this Python. Run it with the API's environment\n"
                 "(api/.venv/Scripts/python scripts/deploy_hf.py ...) or `pip install huggingface_hub` first.")

    if subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout.strip():
        sys.exit("commit your changes first: the Space is built from a clean commit")
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    api = HfApi()
    user = api.whoami()["name"]
    repo_id = f"{user}/{args.space}"
    if args.static:
        sys.path.insert(0, str(ROOT / "scripts"))
        from build_static_space import build

        with tempfile.TemporaryDirectory(prefix="jachaipath-static-") as tmp:
            site = build(Path(tmp) / "site")
            api.create_repo(repo_id, repo_type="space", space_sdk="static", private=args.private, exist_ok=True)
            api.upload_folder(folder_path=str(site), repo_id=repo_id, repo_type="space",
                              commit_message=f"Deploy JachaiPath light demo {sha}", delete_patterns=["*"])
        print(f"https://huggingface.co/spaces/{repo_id}")
        return 0
    with tempfile.TemporaryDirectory(prefix="jachaipath-space-") as tmp:
        stage = Path(tmp)
        archive = subprocess.run(["git", "archive", "--format=tar", "HEAD"], cwd=ROOT, capture_output=True, check=True).stdout
        tarfile.open(fileobj=io.BytesIO(archive)).extractall(stage, filter="data")
        (stage / "README.md").rename(stage / "PROJECT_README.md")
        shutil.copyfile(ROOT / "deploy/huggingface/README.md", stage / "README.md")
        shutil.copyfile(ROOT / "deploy/huggingface/Dockerfile", stage / "Dockerfile")
        api.create_repo(repo_id, repo_type="space", space_sdk="docker", private=args.private, exist_ok=True)
        api.upload_folder(folder_path=str(stage), repo_id=repo_id, repo_type="space",
                          commit_message=f"Deploy JachaiPath {sha}", delete_patterns=["*"])
    print(f"https://huggingface.co/spaces/{repo_id}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
