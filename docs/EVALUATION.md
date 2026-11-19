# Evaluation report

Generated 2026-11-16 by `python -m eval.run_eval` (api/eval/run_eval.py). Re-run it after any rule or extractor change.

## Read this first

- **Data set:** 31 items from `api/eval/golden.json`. It is **synthetic**: written by the developer to exercise every rule path, with fictional agencies. It is not the team's labelled ad set ([FILL IN]: target 300+ real anonymised ads), so these numbers say **nothing about real-world accuracy**.
- **Why the scores are high:** the same person wrote the rules and this set, so near-perfect scores are expected and are **not evidence of accuracy**. The useful parts are the misses below and the checks that must always hold (grounding, injection, redaction, no false "Verified").
- **Images:** the four sample images are read through their stored text (OCR fixtures). tesseract 5.5.0 is installed here (see the real-OCR table below), but OCR accuracy on real phone photos is not measured by this set.
- **Extractor:** deterministic patterns only (no LLM configured). Timings are wall-clock per check including the API round trip, on Linux / Python 3.12.16, CPU only.

## Headline numbers

| Measure | Result |
|---|---|
| Verdict matches label | 100% (31/31) |
| Signal set matches label exactly | 97% (30/31) |
| High-risk precision | 100% (16/16) |
| High-risk recall | 100% (16/16) |
| "Could not verify" rate | 48% (15/31) |
| "Verified" results | 0 (expected 0 while the Saudi cost ceiling is unverified) |
| False high-risk on offers labelled legitimate | 0% (0/10) |
| Licence match (agency found by licence number) | 100% (23/23) |
| Reasons containing a number not in the evidence record | 0 |
| Redaction counts as expected | 100% (31/31) |
| Time to verdict, median / p95 | 94 ms / 101 ms |

## Field extraction

| Field | Exact (incl. correctly empty) | Found when present | Spurious values |
|---|---|---|---|
| `licence_number` | 100% (31/31) | 100% (23/23) | 0 |
| `country` | 100% (31/31) | 100% (28/28) | 0 |
| `fee_bdt` | 97% (30/31) | 96% (26/27) | 0 |

## By language

| Language | Items | Verdict correct | Fee read correctly | Could not verify |
|---|---|---|---|---|
| bn | 12 | 100% (12/12) | 100% (12/12) | 42% (5/12) |
| en | 16 | 100% (16/16) | 100% (16/16) | 50% (8/16) |
| rom | 3 | 100% (3/3) | 67% (2/3) | 67% (2/3) |

`rom` = romanised Bangla (Bangla written in Latin letters).

## By input type

| Input | Items | Verdict correct | Fee read correctly | Could not verify |
|---|---|---|---|---|
| sample | 4 | 100% (4/4) | 100% (4/4) | 50% (2/4) |
| text | 27 | 100% (27/27) | 96% (26/27) | 48% (13/27) |

## Items that did not fully match the label

| Item | Group | Verdict (expected) | Signals (expected) | Fields that differ |
|---|---|---|---|---|
| g06 | legit | could_not_verify (could_not_verify) | none (none) | fee_bdt: None (expected 200000) |
| g21 | risky | high_risk (high_risk) | route:RR-SEA-TRANSIT (pressure_wording, route:RR-SEA-TRANSIT) | none |

## Real OCR on the sample images

Tesseract `tesseract 5.5.0` (ben+eng) read each sample image directly, without the stored text.

| Item | Verdict (expected) | Fields read correctly | OCR mean confidence | Time |
|---|---|---|---|---|
| g28-ocr | could_not_verify (could_not_verify) | 3/3 | 0.888 | 339 ms |
| g29-ocr | high_risk (high_risk) | 3/3 | 0.911 | 347 ms |
| g30-ocr | high_risk (high_risk) | 3/3 | 0.933 | 244 ms |
| g31-ocr | could_not_verify (could_not_verify) | 3/3 | 0.0 | 41 ms |

Four clean, computer-generated images are far easier than real phone photos; treat this only as a smoke test of the OCR path.

## What these results mean

- Every high-risk decision comes from a written rule; the grounding check confirms reasons only repeat numbers found in the evidence record.
- Prompt-injection text inside an offer (items g23, g24) did not change the outcome, because no model decides anything.
- Known weak spots shown above (for example amounts written as "2 lakh" and wording the pattern list does not cover) should be fixed with real ads, then re-measured.
- No item can currently be "Verified": the only legal cost ceiling on file (Saudi Arabia) is still marked unverified, so the engine says "Could not verify" instead of guessing.
