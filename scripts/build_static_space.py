"""Build the free, static Hugging Face Space: the JachaiPath rules running in the browser.

    python scripts/build_static_space.py [--out deploy/static-space/build]

Copies, unchanged, the server's rules code (text, messages, extract, tools, verdict, complaint,
privacy, countries) plus the small browser stand-ins in deploy/static-space/shims, the demo rule
tables, countries and sample offers. The page (deploy/static-space/index.html, app.js) runs it with
Pyodide; photos are read in the browser with tesseract.js. Nothing is uploaded anywhere.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "deploy" / "static-space"
REAL = ["pipeline/text.py", "pipeline/messages.py", "pipeline/extract.py", "pipeline/tools.py", "pipeline/verdict.py",
        "pipeline/complaint.py", "privacy.py", "countries.py"]
RULES = ["licence_snapshot", "route_rules", "text_signals", "complaint_channels"]


def build(out: Path) -> Path:
    shutil.rmtree(out, ignore_errors=True)
    py = out / "py"
    files: list[str] = []

    def put(dest: Path, src: Path) -> None:
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
        files.append(dest.relative_to(out).as_posix())

    for rel in REAL:
        put(py / "app" / rel, ROOT / "api" / "app" / rel)
    for shim in sorted((SRC / "shims").rglob("*.py")):
        put(py / shim.relative_to(SRC / "shims"), shim)
    for name in RULES:
        put(py / "data" / "rules" / f"{name}.json", ROOT / "data" / "rules" / f"{name}.json")
    for country in sorted((ROOT / "data" / "countries").glob("*/country.json")):
        put(py / "data" / "countries" / country.parent.name / "country.json", country)
    manifest = json.loads((ROOT / "data" / "samples" / "manifest.json").read_text(encoding="utf-8"))
    samples = []
    for sid, meta in manifest.items():
        (out / "samples").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / "data" / "samples" / "images" / meta["image"], out / "samples" / meta["image"])
        samples.append({"id": sid, "image": f"samples/{meta['image']}", "quality": meta.get("quality", "ok"),
                        "text": (ROOT / "data" / "samples" / f"{sid}.txt").read_text(encoding="utf-8")})
    (out / "files.json").write_text(json.dumps({"py": files, "samples": samples}, ensure_ascii=False), encoding="utf-8")
    for name in ("index.html", "app.js", "style.css", "README.md"):
        shutil.copyfile(SRC / name, out / name)
    # The app's own fonts (OFL), served from the Space so the page needs no third-party font host.
    (out / "fonts").mkdir(exist_ok=True)
    for font in sorted((ROOT / "web" / "app" / "fonts").glob("*")):
        if font.suffix in (".woff2", ".txt"):
            shutil.copyfile(font, out / "fonts" / font.name)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=SRC / "build")
    out = build(ap.parse_args().out)
    print(f"built {out} ({sum(1 for _ in out.rglob('*') if _.is_file())} files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
