"""Train the wording classifier (TF-IDF char 2-5 grams + logistic regression).

    python scripts/train_classifier.py              # reads data/labelled/
    make train

Input: every *.jsonl and *.csv file in data/labelled/ (see its README):
    {"text": "...", "label": "high_risk" | "ok", "source": "...", "source_date": "YYYY-MM-DD"}
Texts are redacted (phones, IDs, passports) before training, like at run time.

Split: 60% train / 20% validation / 20% test, stratified, fixed seed. The
decision threshold is chosen on validation: the lowest threshold whose
precision >= CLASSIFIER_MIN_PRECISION (else 0.5). Test metrics at that
threshold are what /health shows and what gates the classifier's use.

Output: MODELS_DIR/classifier/model.joblib + metrics.json.
Refuses (exit 2, nothing written) with fewer than MIN_PER_CLASS examples per class.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import settings  # noqa: E402
from app.ml import catalog  # noqa: E402
from app.ml.classifier import build_pipeline  # noqa: E402
from app.privacy import redact  # noqa: E402

MIN_PER_CLASS = 20
LABELS = {"high_risk": 1, "ok": 0}
SEED = 20261119


def load(folder: Path) -> tuple[list[str], list[int], list[str]]:
    texts, labels, files = [], [], []
    for path in sorted(folder.glob("*.jsonl")) + sorted(folder.glob("*.csv")):
        rows = []
        if path.suffix == ".jsonl":
            for i, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                if line.strip():
                    try:
                        rows.append(json.loads(line))
                    except json.JSONDecodeError:
                        sys.exit(f"{path.name}:{i}: not valid JSON")
        else:
            with path.open(encoding="utf-8", newline="") as fh:
                rows = list(csv.DictReader(fh))
        n = 0
        for r in rows:
            label, text = str(r.get("label", "")).strip(), str(r.get("text", "")).strip()
            if label in LABELS and text:
                texts.append(redact(text).text)
                labels.append(LABELS[label])
                n += 1
        files.append(f"{path.name} ({n})")
    return texts, labels, files


def pr(y_true: list[int], probs: list[float], t: float) -> dict[str, float]:
    tp = sum(1 for y, p in zip(y_true, probs) if p >= t and y == 1)
    fp = sum(1 for y, p in zip(y_true, probs) if p >= t and y == 0)
    fn = sum(1 for y, p in zip(y_true, probs) if p < t and y == 1)
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return {"precision": round(prec, 3), "recall": round(rec, 3), "f1": round(f1, 3), "n": len(y_true),
            "positives": sum(y_true), "tp": tp, "fp": fp, "fn": fn}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", type=Path, default=settings.data_dir / "labelled")
    ap.add_argument("--out", type=Path, default=catalog.path(catalog.CLASSIFIER))
    args = ap.parse_args()

    texts, labels, files = load(args.data)
    pos, neg = sum(labels), len(labels) - sum(labels)
    print(f"labelled examples: {len(labels)} (high_risk {pos}, ok {neg}) from {', '.join(files) or 'no files'}")
    if min(pos, neg) < MIN_PER_CLASS:
        print(f"NOT TRAINED: need at least {MIN_PER_CLASS} examples of each label in {args.data} "
              f"(see its README). Nothing was written; the wording step keeps using rules only.")
        return 2

    from sklearn.model_selection import train_test_split

    x_tr, x_rest, y_tr, y_rest = train_test_split(texts, labels, test_size=0.4, stratify=labels, random_state=SEED)
    x_val, x_te, y_val, y_te = train_test_split(x_rest, y_rest, test_size=0.5, stratify=y_rest, random_state=SEED)
    model = build_pipeline().fit(x_tr, y_tr)
    p_val = list(model.predict_proba(x_val)[:, 1])
    threshold = 0.5
    for t in sorted({round(p, 3) for p in p_val}):
        if pr(y_val, p_val, t)["precision"] >= settings.classifier_min_precision and pr(y_val, p_val, t)["tp"] > 0:
            threshold = t
            break
    p_te = list(model.predict_proba(x_te)[:, 1])
    metrics = {
        "model": "tfidf-char_wb-2-5 + logistic-regression(class_weight=balanced)",
        "trainedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data": {"folder": str(args.data), "files": files, "n": len(labels), "highRisk": pos, "ok": neg},
        "split": {"train": len(y_tr), "validation": len(y_val), "test": len(y_te), "seed": SEED},
        "threshold": threshold, "precisionFloor": settings.classifier_min_precision,
        "validation": pr(y_val, p_val, threshold), "test": pr(y_te, p_te, threshold),
    }
    # Refit on train + validation for the saved model; the reported test set stays unseen.
    model = build_pipeline().fit(x_tr + x_val, y_tr + y_val)
    # Job-offer check: the app scores overseas job offers, which may differ from the training data.
    # Any false alarm on an offer labelled legitimate vetoes the classifier's use (classifier.usable).
    jobs = job_offer_items()
    if jobs:
        pj = list(model.predict_proba([t for t, _ in jobs])[:, 1])
        yj = [y for _, y in jobs]
        metrics["jobOffers"] = {**pr(yj, pj, threshold), "source": str(EVAL_ITEMS.relative_to(ROOT)),
                                "note": "synthetic job offers (data/eval); a veto check, not evidence of accuracy"}
    args.out.mkdir(parents=True, exist_ok=True)
    import joblib

    joblib.dump(model, args.out / "model.joblib")
    (args.out / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    t = metrics["test"]
    from app.ml.classifier import TfidfLogRegClassifier

    usable = TfidfLogRegClassifier().usable(metrics)
    print(f"held-out test: precision {t['precision']}, recall {t['recall']}, n {t['n']} at threshold {threshold}")
    if jobs:
        j = metrics["jobOffers"]
        print(f"job offers (synthetic): precision {j['precision']}, recall {j['recall']}, false alarms on legitimate {j['fp']} of {j['n'] - j['positives']}")
    print(f"saved to {args.out}. Used by the wording step: {'yes' if usable else 'NO (precision floor, too few test examples, or a false alarm on a legitimate job offer)'}")
    return 0


ROOT = Path(__file__).resolve().parents[2]
EVAL_ITEMS = ROOT / "data" / "eval" / "items.jsonl"


def job_offer_items() -> list[tuple[str, int]]:
    if not EVAL_ITEMS.exists():
        return []
    out = []
    for line in EVAL_ITEMS.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        it = json.loads(line)
        y = {"legit": 0, "risky": 1}.get(it.get("group") or "")
        if y is not None and it.get("text"):
            out.append((redact(it["text"]).text, y))
    return out


if __name__ == "__main__":
    sys.exit(main())
