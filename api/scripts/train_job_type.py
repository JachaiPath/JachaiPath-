"""Train an employment-type model from the International Jobs Dataset archive."""
import argparse
import csv
import hashlib
import io
import json
import re
import zipfile
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    unique = {}
    conflicts = set()
    count = 0
    with zipfile.ZipFile(args.archive) as archive, archive.open("allJobs.csv") as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig")):
            count += 1
            title = re.sub(r"\s*[-–]?\s*job\s+\d+\s*$", "", row["Job-Title"], flags=re.I)
            text = " ".join((title + " " + row["Description"]).casefold().split())
            label = row["Job-Type"].strip()
            if not label or not text:
                continue
            if text in unique and unique[text] != label:
                conflicts.add(text)
            unique[text] = label
    rows = sorted(set(unique) - conflicts)
    def labels(items):
        return [unique[t] for t in items]
    seed = 20261119
    pool, test = train_test_split(rows, test_size=.20, random_state=seed, stratify=labels(rows))
    train, _ = train_test_split(pool, train_size=.30, random_state=seed, stratify=labels(pool))
    model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), max_features=65000, sublinear_tf=True),
                          LogisticRegression(max_iter=300, class_weight="balanced", random_state=seed))
    model.fit(train, labels(train))
    predictions = model.predict(test)
    metrics = dict(source="dilshaansandhu/international-jobs-dataset", seed=seed,
                   sha256=hashlib.sha256(args.archive.read_bytes()).hexdigest(), rawRows=count,
                   distinctLabelled=len(rows), conflictingTexts=len(conflicts), trainPool=len(pool),
                   train=len(train), test=len(test), accuracy=accuracy_score(labels(test), predictions),
                   report=classification_report(labels(test), predictions, output_dict=True, zero_division=0))
    args.out.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, args.out / "model.joblib", compress=3)
    (args.out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics))


if __name__ == "__main__":
    main()
