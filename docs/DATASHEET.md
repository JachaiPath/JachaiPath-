# Datasheet: labelled ad set

## Status
**Not built yet** ([FILL IN]). Target: 300+ anonymised job ads and offer letters, labelled by the team. Until it exists, the only evaluation data is the synthetic set in `api/eval/golden.json` (31 items written by the developer; see [EVALUATION.md](EVALUATION.md)).

## Planned collection method (to agree with the team)
- **Sources:** offers that workers or partner NGOs share with consent, and public social-media job posts. [FILL IN] the partners, or "none yet".
- **Collection:** keep only the image or text of the offer. Never the sender's details.

## Anonymisation (required before an item enters the set)
- Run `privacy.redact` (ID, passport and phone numbers), then check by hand for names and faces and cover them.
- Agency names and licence numbers stay, because they are the facts being checked.
- Faces and personal names of workers are removed.

## Labels per item
- Verdict: `verified`, `could_not_verify` or `high_risk`.
- Signal codes (see [RULES.md](RULES.md)).
- Field values: licence number, agency, country, job, salary, fee.
- Image quality: ok, blurry, cropped or handwritten.
- Language: bn, en or romanised Bangla.
- Channel: post, letter, chat or document.

## Annotator agreement
Two annotators per item. Report Cohen's kappa on the verdict, and resolve disagreements by discussion. [FILL IN] once labelled.

## Known gaps to watch
Few Verified examples, because the ceilings are unverified; over-representation of Saudi offers; urban phone photos vs rural ones; little romanised Bangla.

## Use
Evaluation only, kept out of any rule tuning or training. Changes to rules must be justified on a separate development split.
