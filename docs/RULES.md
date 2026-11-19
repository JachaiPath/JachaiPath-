# Decision rules

Every verdict is computed by deterministic code from these tables. The language
model (optional) can only *find* fields in the text; it never decides anything
and never writes a reason. Code: `api/app/pipeline/tools.py` and `verdict.py`.

Each decision cites the rule id below and the version of every rule-table row it
used. Both are stored in the evidence record.

## Outcomes per step

| Outcome | Meaning |
|---|---|
| `ok` | The step found nothing wrong, using rows allowed to support a positive result |
| `warning` | The step raised at least one **high-risk signal** |
| `missing` | Something could not be read, matched or confirmed (never guessed) |

A row may support an `ok` only if `verified = true`, or if it is a fictional demo
row (`demo = true`) while demo mode is on. An unverified row can still raise a
warning; the card then shows "source not yet verified".

## Read (step `read_image`)

| Situation | Result |
|---|---|
| Photo too blurry (edge variance < 250; tuned on 4 sample images only) | missing `image_blurry` |
| No OCR available for this profile (e.g. Tesseract or the model missing) | missing `ocr_unavailable` |
| PDF without a text layer, and its rendered pages read nothing | missing `pdf_no_text` |
| No text found | missing `text_unreadable` |
| Text read | ok. All later steps run on the **redacted** text. |

When the read step is `missing`, every later step is `skipped`.

**Routing (plain code, `pipeline/reading.py`):** an image passes the blur gate, then document OCR (Tesseract
ben+eng). If that read is a clean document (mean confidence ≥ 0.70 and ≥ 60 characters) it is used. Otherwise
the image is treated as an ad or screenshot and read by the profile's ad-image OCR (gpu: Qwen3.5-9B vision;
cpu: EasyOCR). A vision-model read has no per-word confidence: its quality is 0.70, raised up to 0.95 only by
its character-trigram agreement with the Tesseract read. An unconfirmed vision read therefore stays below 0.8,
so it can never produce `licence_not_found` (L3) on its own.

## Fields (step `find_agency`)

Patterns extract `agency_name`, `licence_number`, `country`, `job`, `salary`,
`fee_bdt`, `visa_type` and `contact_channel`. Confidence is multiplied by the
OCR mean confidence. **Any field below 0.6 confidence is treated as unreadable.**
Licence numbers are normalised to `RL-<letter><4 digits>`; the real licence
format is [VERIFY]. Phones are found by the redaction regex before anything else
sees the text; `contact_phone` keeps only the masked last two digits and a keyed hash.

**Language model (after the regex):** asked only when `agency_name`, `licence_number`, `fee_bdt` or
`country` is still missing. Its JSON is constrained by a schema (llama.cpp) and validated with Pydantic;
invalid output is retried once, then the invalid fields are unknown. A value is accepted only if it
literally appears in the text (grounding), at confidence 0.65–0.75, and it never overrides a regex match.

## L: licence (`check_licence`)

| # | Condition | Result |
|---|---|---|
| L1a | Licence number read, found in the list, status `active`, name consistent | ok (missing `licence_source_unverified` if the row is not verified) |
| L1b | Licence number found, status suspended / cancelled / expired | **high** `licence_not_active` |
| L2 | Licence number found, but the agency name in the offer differs (similarity < 0.75 to both list names) | **high** `licence_name_mismatch` |
| L3 | Licence number read clearly (≥ 0.8) and not in the list | **high** `licence_not_found` |
| L3b | Licence number **read by OCR**, not in the list, but within one character of a listed number (after mapping look-alikes 0/O/D, 1/I/l/7, 5/S, 8/B, 6/G, 2/Z) | missing `licence_near_match`, with the near match, its score and status on the card (never high-risk) |
| L4 | Licence number read but unclear (< 0.8) and not in the list | missing `licence_unclear` |
| L5 | Licence number present but below 0.6 confidence | missing `licence_unclear` |
| L6 | No licence number; agency name matches a list entry (≥ 0.85) | missing `licence_missing` + note `name_only_match` (never a decision) |
| L7 | Neither licence number nor agency name | missing `licence_missing` |

## C: cost (`check_cost`)

| # | Condition | Result |
|---|---|---|
| C0 | Destination country not found | missing `country_missing` |
| C0b | Total cost not stated | missing `fee_missing` |
| C0c | No legal ceiling on file for the country | missing `ceiling_missing` |
| C1 | Fee ≤ ceiling and the ceiling row is verified | ok |
| C2 | Fee > ceiling (verified or not) | **high** `cost_above_ceiling` (shows the multiple and overcharge) |
| C3 | Fee ≤ ceiling but the ceiling row is unverified | missing `ceiling_unverified` |
| W1 | Salary + currency + exchange rate on file | months of wages to recover the fee and the legal ceiling (informational) |

Only Saudi Arabia has a ceiling on file (Tk 165,000, `verified: false`,
[VERIFY against the original circular]). Every other country returns C0c.

## R: route (`check_route`)

| # | Condition | Result |
|---|---|---|
| R1 | Any pattern of a `severity: high` route rule appears in the text | **high** `route:<rule id>` |
| R2 | A `severity: note` rule matches | note only |
| R3 | No rule matches | ok |

Seed rules: `RR-VISIT-VISA`, `RR-VISA-AFTER-ARRIVAL`, `RR-SEA-TRANSIT`. All are
team-written, `verified: false`, and wait for an official advisory link [VERIFY].

## T: wording (`check_wording`)

Each wording group adds its weight once if any of its patterns appears. With
seed thresholds medium = 2 and high = 5:

| # | Score | Result |
|---|---|---|
| T1 | ≥ 5 | **high** `pressure_wording` |
| T2 | 2 to 4 | note `wording_medium` (no effect on the verdict) |
| T3 | < 2 | ok |
| T4 | 2 to 4, and the trained wording classifier scores ≥ its threshold, **and** its saved held-out precision is ≥ `CLASSIFIER_MIN_PRECISION` (0.9) on ≥ 50 test examples | **high** `pressure_wording` (rule `T4-classifier-lift`) |

The classifier (TF-IDF character 2–5 grams + logistic regression, `make train`) can never create a signal
from a low score on its own. It is not trained yet (no real labelled data), so T4 cannot fire today; its score is
recorded on the wording card when a model exists.

## V: verdict (`verdict.py`, decision table V-1)

| # | Condition | Verdict |
|---|---|---|
| V1 | Any high-risk signal from any step | **High-risk signals** (`high_risk`) |
| V2 | Otherwise, anything missing or unclear | **Could not verify** (`could_not_verify`) |
| V3 | Otherwise | **Verified** (`verified`) |

"Verified" therefore needs all of the following:

- the licence matched by number and is active
- the cost is within a *verified* legal ceiling
- no route rule matched
- the wording score is below the high band
- every row used is allowed to support a positive result

## Wording rules for people

- **Three states only.** Results never call an agency or person fraudulent, fake or a scam. `scripts/check-copy.mjs` fails the build if that wording appears in copy, the API or the seed data.
- **Reasons come from fixed templates** (`api/app/pipeline/messages.py`) filled with values from the evidence record. The evaluation's grounding check confirms that no reason contains a number that is not in its record.
