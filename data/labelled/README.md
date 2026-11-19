# Labelled ads for the wording classifier (`make train`)

Empty on purpose: there is no real labelled data yet, and the classifier is never trained on made-up examples.

`make train` reads every `*.jsonl` and `*.csv` file here. One example per line or row:

```json
{"text": "the ad text as written", "label": "high_risk", "source": "where it came from", "source_date": "2026-11-01"}
```

- `label`: `high_risk` (a reviewed ad with clear high-risk signs) or `ok` (a reviewed, legitimate ad).
- Texts are redacted (phones, ID and passport numbers) before training, but remove personal data before adding them
  anyway.
- At least 20 examples of each label are needed to train. To *use* the model, its held-out test precision must reach
  `CLASSIFIER_MIN_PRECISION` (0.9) on at least 50 test examples, so in practice about 250+ labelled ads.

The model is TF-IDF character 2–5 grams + logistic regression. Output: `MODELS_DIR/classifier/model.joblib` and
`metrics.json`. Even when trained, it can only lift a *medium* wording score to high (rule T4 in
[docs/RULES.md](../../docs/RULES.md)). It never creates a signal on its own.
