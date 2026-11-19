# Model card

JachaiPath uses models only to *read*. Decisions are code (see [RULES.md](RULES.md)).
Every call is logged with model name, version, latency and outcome, both in the
`model_calls` table and in the check's evidence record.

## Tesseract OCR (`ben` + `eng`)
- **Purpose:** turn an offer photo into text.
- **Licence:** Apache-2.0 (Tesseract engine and tessdata models).
- **Where it runs:** inside the API container, on CPU. Not installed on the development machine used for this build. Without it, image checks return "Could not verify".
- **Known limits:**
  - Handwriting, low light, glare, skew, stylised social-media fonts, mixed Bangla/English lines and screenshots of screenshots.
  - Bangla conjunct errors can break name matching.
  - The blur gate (edge variance < 250) was tuned on four sample images only.
- **Measured accuracy:** **not measured** (see [EVALUATION.md](EVALUATION.md)).

## Deterministic field extractor (`pipeline/extract.py`)
- **Purpose:** find the licence number, agency name, country, job, salary, fee, visa type and contact channel.
- **Licence:** project code.
- **Known limits:**
  - Amounts in words ("2 lakh") are not parsed.
  - Romanised Bangla is only partly covered.
  - The "largest taka amount" fallback may pick the wrong number when no fee word is nearby; confidence is then 0.6.
  - Licence-number formats other than `RL-…` or "licence no. NNNN" are missed.

## Optional LLM extractor (`pipeline/llm.py`, off by default)
- **Purpose:** fill fields the patterns missed. Values are accepted only if they appear verbatim in the redacted text.
- **Suggested:** a small open-weight instruction model served by Ollama on the same machine (e.g. a 3B model on 16 GB CPU RAM). Check each model's own licence before use; some forbid commercial use.
- **Safety:**
  - Only redacted text is sent.
  - The offer text is marked as untrusted data.
  - Output must match a strict JSON schema; it is retried once, then dropped.
  - The model can't decide or explain anything.
- **Measured accuracy:** not measured. The harness ran with the LLM switched off.

## Text to speech
- **What it is:** the phone's own voice through the Web Speech API (`bn-BD` / `bn-IN`).
- **Quality and availability:** depend on the device. Many low-cost phones need the Google Bangla voice installed.
- **Fallback:** the screen says plainly when no Bangla voice exists.

## Linking signals (not ML)
- **Phone numbers:** keyed SHA-256 HMAC.
- **Templates:** 64-bit SimHash over word 3-grams of the redacted text, with digits stripped. Distance ≤ 6 counts as the same template; this is untuned.
