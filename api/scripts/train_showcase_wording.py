"""Train and evaluate the showcase wording candidate on EMSCAD and local Bangla messages."""
import argparse
import csv
import hashlib
import html
import io
import json
import random
import re
import zipfile
from collections import defaultdict
from pathlib import Path

import joblib
from sklearn.model_selection import train_test_split

from train_classifier import SEED, ROOT, build_pipeline, job_offer_items, load, pr, redact, settings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    groups = defaultdict(list)
    seen = {}
    conflicts = set()

    def add(text, label, source):
        key = " ".join(redact(text).text.casefold().split())
        if key and key in seen and seen[key][0] != label:
            conflicts.add(key)
        elif key:
            seen[key] = (label, source)

    with zipfile.ZipFile(args.archive) as archive, archive.open("fake_job_postings.csv") as stream:
        for row in csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")):
            body = html.unescape(re.sub("<[^>]+>", " ", row["description"]))
            add(body, int(row["fraudulent"]), "EMSCAD")
    texts, labels, _ = load(ROOT / "data" / "labelled")
    for text, label in zip(texts, labels):
        add(text, label, "Bangla messages")
    for text, (label, source) in seen.items():
        if text not in conflicts:
            groups[source, label].append(text)
    rng = random.Random(SEED)
    splits = defaultdict(list)
    counts = {}
    for (source, label), texts in sorted(groups.items()):
        train, hold = train_test_split(sorted(texts), test_size=.4, random_state=SEED)
        val, test = train_test_split(hold, test_size=.5, random_state=SEED)
        pool = len(train)
        if source == "EMSCAD":
            train = rng.sample(train, round(.3 * pool))
        counts[f"{source} / {label}"] = dict(pool=pool, train=len(train), validation=len(val), test=len(test))
        for name, subset in [("train", train), ("validation", val), ("test", test)]:
            splits[name].extend((t, label, source) for t in subset)
    x, y, _ = zip(*splits["train"])
    model = build_pipeline().fit(x, y)
    def scores(rows):
        texts, labels, _ = zip(*rows)
        return labels, model.predict_proba(texts)[:, 1]
    yv, pv = scores(splits["validation"])
    threshold = next((t for t in sorted(set(pv)) if pr(yv, pv, t)["precision"] >= settings.classifier_min_precision), 1.)
    test = splits["test"]
    offers = job_offer_items()
    metrics = dict(seed=SEED, split=counts, threshold=threshold,
                   archiveSHA256=hashlib.sha256(args.archive.read_bytes()).hexdigest(),
                   conflictingTextsExcluded=len(conflicts), validation=pr(yv, pv, threshold),
                   test=pr(*scores(test), threshold), bySource={}, jobOffers=pr(
                       [y for _, y in offers], model.predict_proba([t for t, _ in offers])[:, 1], threshold))
    for source in sorted({s for _, _, s in test}):
        metrics["bySource"][source] = pr(*scores([r for r in test if r[2] == source]), threshold)
    args.out.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, args.out / "model.joblib")
    (args.out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
