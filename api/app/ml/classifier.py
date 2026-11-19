"""Wording classifier: TF-IDF character 2-5 grams + logistic regression.

Same implementation in every profile (it is small and CPU-only). It is
trained by scripts/train_classifier.py from data/labelled/ and saved to
MODELS_DIR/classifier/ with its held-out metrics. It is only *used* by the
wording step when the saved held-out precision clears
CLASSIFIER_MIN_PRECISION on at least CLASSIFIER_MIN_TEST test examples; until
then the score is recorded in the evidence but cannot change anything.

The model file is a joblib pickle written by our own training script.
Never put a model file from an unknown source in MODELS_DIR/classifier.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..config import settings
from . import catalog
from .base import Call, ClassifierScore, WordingClassifier, log_call, timed


def build_pipeline():
    """The exact model the brief specifies (used by the training script)."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline

    return Pipeline([
        ("tfidf", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=1, sublinear_tf=True, max_features=200_000)),
        ("lr", LogisticRegression(class_weight="balanced", max_iter=2000, C=4.0)),
    ])


class TfidfLogRegClassifier(WordingClassifier):
    name = "sklearn"
    model_id = "tfidf-char2-5+logreg"

    def __init__(self) -> None:
        super().__init__()
        self._model = None
        self._metrics: dict[str, Any] = {}

    def _dir(self) -> Path:
        return catalog.path(catalog.CLASSIFIER)

    def available(self) -> tuple[bool, str]:
        if not (self._dir() / "model.joblib").exists():
            return False, "not trained (add data/labelled/, run make train)"
        return True, ""

    def metrics(self) -> dict[str, Any]:
        p = self._dir() / "metrics.json"
        try:
            return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
        except (OSError, json.JSONDecodeError):
            return {}

    def usable(self, m: dict[str, Any]) -> bool:
        """Held-out precision >= the floor on enough test examples, AND no false alarm on any job offer
        labelled legitimate (metrics["jobOffers"], written by the training script). The second check
        guards against a model trained on other kinds of messages raising risk on genuine job offers."""
        test = m.get("test", {})
        jobs = m.get("jobOffers")
        return (float(test.get("precision", 0)) >= settings.classifier_min_precision
                and int(test.get("n", 0)) >= settings.classifier_min_test
                and (jobs is None or int(jobs.get("fp", 1)) == 0))

    def load(self) -> None:
        with self._lock:
            if self._model is None and self.available()[0]:
                import joblib

                self._model = joblib.load(self._dir() / "model.joblib")
                self._metrics = self.metrics()
            self._loaded = self._model is not None

    def unload(self) -> None:
        self._model, self._loaded = None, False

    def info(self) -> dict[str, Any]:
        out = super().info()
        m = self.metrics()
        out["heldOut"] = m.get("test") or None
        out["usable"] = self.usable(m) if m else False
        return out

    def score(self, text: str) -> ClassifierScore:
        with timed(self.task, self.model_id) as call:
            if not self.available()[0]:
                call.outcome = "unavailable"
                return ClassifierScore(None, False, None, {}, call)
            self.load()
            p = float(self._model.predict_proba([text])[0][1])  # type: ignore[union-attr]
            m = self._metrics
            call.outcome, call.version = "ok", str(m.get("trainedAt", ""))
            return ClassifierScore(round(p, 4), self.usable(m), m.get("threshold"), m.get("test", {}), call)


def unavailable_score() -> ClassifierScore:
    return ClassifierScore(None, False, None, {},
                           log_call(Call("classify", "none", settings.model_profile, 0, "unavailable")))
