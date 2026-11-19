# Ethics and safeguards

## Principles
1. **Signals, not accusations.** Three states only. No result calls an agency or person fraudulent, fake or a scam. A build check enforces the wording.
2. **Code decides; models read.** Reasons are fixed templates filled from the evidence record.
3. **Never guess.** Unreadable or unmatched means "Could not verify", with what is missing and what the worker can do.
4. **Unverified sources stay labelled.** An unverified row can raise a warning but can never produce "Verified".
5. **Workers are never charged and never identified.**

## Consent and retention
| What | Default | Worker's control |
|---|---|---|
| First-use notice (what is processed, kept and deleted) | Shown before the first upload; the API requires `consent=true` | One tap to accept; link to details |
| Uploaded image | Deleted right after reading | "Keep my photo" switch (off), kept for 30 days for officer review |
| Text read from the image | Stored only after ID, passport and phone numbers are hidden | Delete my data |
| Result preview on the phone | Last 5 results on the device only | Delete my data also clears it |
| Complaint draft | Never stored | Edits it freely |
| Appeal message | Stored redacted | Deleted with the check |

## Appeals
1. The worker presses "Think this result is wrong?", chooses a reason and may add a note (without personal numbers).
2. They get a code, `AP-XXXXXX`.
3. A Reviewer sees the evidence and decides "result stands" or "result was wrong", with a note the worker can read using the code.
4. Every decision is audited.

"Result was wrong" decisions are a quality signal. Track them to fix rules. [FILL IN] the target review time with partners.

## Fairness checks
- **Breakdowns:** the evaluation harness reports results by language (Bangla, English, romanised Bangla), by input type, and the false high-risk rate on offers labelled legitimate.
- **Current weakness:** romanised Bangla and amounts written in words.
- **Known risk:** small, legitimate agencies with typos in their names could trigger `licence_name_mismatch`. The threshold (0.75 similarity) must be reviewed on real data, and appeals monitored.
- **District view:** shows where *agencies* have offices, never where workers live.

## Harms considered
| Risk | Mitigation |
|---|---|
| False "Verified" leads a worker to pay | Verified needs every check to pass on verified rows; even then the screen says to read the contract |
| False "High-risk" harms an agency's reputation | Neutral wording, evidence with sources, appeals, Reviewer oversight, no public naming beyond the worker's own result |
| Leaked worker data | Nothing identifying is stored; redaction; hashed phone numbers; image deletion; append-only audit |
| Prompt injection via image text | No model decides; injected instructions are inert (tested) |
| Staff misuse | Least-privilege roles, audited evidence views and exports, session revocation |

## Limits stated to users
See the About page: demo data, unverified sources, OCR mistakes, only known patterns, not legal advice, not a government service.
