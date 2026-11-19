"""Download a reproducible regional sample and separate evaluation clips to the given directory."""
import argparse
import csv
import hashlib
import io
import json
import random
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

REV = "ec1613b99066de1cd92dde0e9f054cbb2905d67f"
BASE = f"https://huggingface.co/datasets/bengaliAI/Ben-10/resolve/{REV}/"
SEED = 20261119


def fetch(url):
    for attempt in range(6):
        try:
            with urlopen(url, timeout=55) as response:
                return response.read()
        except OSError:
            if attempt == 5:
                raise
            time.sleep(2 ** attempt)


def select_clips():
    files = json.loads(fetch(f"https://huggingface.co/api/datasets/bengaliAI/Ben-10/revision/{REV}"))["siblings"]
    paths = {Path(f["rfilename"]).name: f["rfilename"] for f in files if f["rfilename"].endswith(".wav")}
    rng = random.Random(SEED)
    selected = []
    seen = set()
    for split, manifest in [("valid", "valid/valid.csv"), ("train", "train/folder_1/train.csv")]:
        groups = defaultdict(list)
        for row in csv.DictReader(io.StringIO(fetch(BASE + manifest).decode("utf-8-sig"))):
            name = row["file_name"].strip()
            text = " ".join(row["transcripts"].split())
            if text and text not in seen and name in paths:
                seen.add(text)
                groups[row["district"].strip()].append((name, text))
        for region, rows in sorted(groups.items()):
            rng.shuffle(rows)
            n = round(len(rows) * 0.3) if split == "train" else min(8, len(rows))
            for i, (name, text) in enumerate(rows[:n]):
                part = split if split == "train" else ("val" if i % 2 else "test")
                selected.append(dict(name=name, text=text, region=region, split=part, remote=paths[name]))
    return selected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    root = parser.parse_args().out
    root.mkdir(parents=True, exist_ok=True)
    selected = select_clips()
    def download(row):
        target = root / row["name"]
        if not target.exists():
            data = fetch(BASE + quote(row["remote"]))
            if data[:4] != b"RIFF":
                raise ValueError(target.name)
            temp = target.with_suffix(".part")
            temp.write_bytes(data)
            temp.replace(target)
        return dict(**row, sha256=hashlib.sha256(target.read_bytes()).hexdigest())
    print("Selected", len(selected), "recordings", flush=True)
    with ThreadPoolExecutor(max_workers=16) as executor:
        records = list(executor.map(download, selected))
    (root / "manifest.json").write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
