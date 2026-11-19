# Evaluation data (`make eval`)

`make eval` runs everything here through the full pipeline with the current `MODEL_PROFILE` and writes
[docs/EVALUATION.md](../../docs/EVALUATION.md).

## What is here now (all synthetic)

| Path | Contents |
|---|---|
| `items.jsonl` | 32 items: 31 written by the developer to exercise every rule path (fictional agencies, demo licence list) + `inj01`, a prompt-injection copy of `g11` |
| `images/*.jpg` | 28 of those items rendered as posters, chats and letters with real Bangla fonts (`web/scripts/make-eval-images.mjs`); odd-numbered ones are tilted, blurred and JPEG-compressed |
| `truth/*.json` | exact transcription (`text`) and expected result (`expected`) for each image |

Synthetic items only test the code paths. **They say nothing about real-world accuracy.**

## What to add (real data)

To measure real OCR and extraction, add **real, anonymised** phone photos of offers:

1. Put the photo in `images/` (`.jpg`, `.png` or `.webp`), e.g. `images/real-0001.jpg`.
2. Add `truth/real-0001.json`:
   ```json
   {
     "text": "every line of text in the photo, typed exactly as written",
     "expected": {
       "verdict": "high_risk | could_not_verify | verified",
       "signals": ["licence_not_found", "cost_above_ceiling"],
       "fields": {"licence_number": "RL-1234", "country": "SA", "fee_bdt": 450000},
       "agency_id": null
     },
     "source": "where it came from (no personal data)",
     "synthetic": false
   }
   ```
3. Before adding a photo: cover faces, names, phone numbers, passport and ID numbers. Only add photos you are
   allowed to use.

Aim for at least 100 photos, across posters, social posts, chat screenshots and printed letters, in Bangla, English
and mixed text. Text-only items (no photo) go in `items.jsonl` with `"kind": "text"`.
