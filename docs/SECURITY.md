# Security and hardening review

*Reviewed 2026-11-16 against the OWASP Top 10 (2021) and the OWASP Top 10 for LLM applications (2025).*

**Status:** a self-review by the builder, not an external audit. [FILL IN] the external review before any real deployment.

## OWASP Top 10

| Risk | Controls in place | Remaining work |
|---|---|---|
| A01 Broken access control | Default-deny matrix enforced on every API endpoint (401/403), the route guard in `proxy.ts`, hidden actions in the UI. Separation of duties: Super Admin can't edit rules or decide appeals. Denied attempts are audited. Tested for 4 roles × 15 endpoints. | Anyone with a check link can read its result. New checks require a separate owner token for deletion. Historical checks retain ID-only deletion |
| A02 Cryptographic failures | scrypt password hashes; session and OTP stored as SHA-256; HMAC-keyed hashes for phones and IPs; ES256 credential signatures; `JP_SECRET_KEY` required outside demo mode | Use TLS at the proxy and set `JP_COOKIE_SECURE=1`; rotate keys [FILL IN procedure] |
| A03 Injection | SQLAlchemy ORM with bound parameters; React escapes all text; OCR text rendered only as plain text; no `dangerouslySetInnerHTML`; the QR code is drawn as an SVG path | none known |
| A04 Insecure design | Code decides, models only read; three-state verdicts; unverified sources can't produce "Verified"; rate limits; consent gate | Threat-model review with partners |
| A05 Security misconfiguration | Security headers on API and web (nosniff, frame DENY, referrer policy, restrictive CSP on the API); `no-store` on staff and check responses; non-root containers | Add a full CSP for the web app once inline scripts are inventoried |
| A06 Vulnerable components | Dependency licence list (`docs/LICENSES.md`); pinned lockfile | Run `npm audit` / `pip-audit` in CI; `npm audit` currently reports moderate advisories in dev tooling (to triage) |
| A07 Authentication failures | 12+ character passwords with complexity and common-password checks; login rate limits per IP and account; optional or required email codes; reset by code with uniform responses; sessions revoked on password/role/active change | WebAuthn for staff (roadmap) |
| A08 Integrity failures | Append-only, hash-chained audit log (DB triggers on SQLite and PostgreSQL, verified); rule tables versioned, never overwritten | Signed container images in CI |
| A09 Logging and monitoring | Audit log for staff actions; `model_calls` table; container health checks | Ship logs to a central store and alert on `access.denied` spikes |
| A10 SSRF | The API makes no outbound requests from user input (the optional LLM URL is server config only) | none |

## OWASP Top 10 for LLM applications

| Risk | Controls |
|---|---|
| LLM01 Prompt injection | Offer text is data. No model decides; reasons are templates. Tested with injected instructions (golden items g23, g24; `test_prompt_injection_in_text_has_no_effect`). If the optional LLM is on, text is wrapped as untrusted, output is schema-constrained, and every value must appear verbatim in the text. |
| LLM02 Sensitive information disclosure | Redaction (IDs, passports, phones) before storage and before any model call |
| LLM05 Improper output handling | LLM output is validated against a strict schema, grounded, and never rendered as HTML |
| LLM06 Excessive agency | The model has no tools and no write access |
| LLM09 Misinformation | Explanations can only repeat evidence-record facts (grounding check: 0 violations) |
| LLM10 Unbounded consumption | Rate limits; text capped at 8000 characters, upload at 8 MB, LLM input at 6000 characters, 60 s timeout |

## Uploads
- **What's accepted:** images are verified by decoding them with Pillow; PDFs by their header. Anything else gets 415.
- **Storage:** random file names under `var/tmp`, deleted after the check or on failure, and swept hourly.
- **Kept images:** re-encoded to JPEG, which strips metadata such as GPS.

## Check retention and deletion

- A queued or running check needs its temporary upload or raw pasted text. On completion or failure the worker scrubs the job payload. The API sweeps abandoned temporary files over an hour old and keeps files that are still needed by active jobs.
- Kept originals are optional. The retention setting defaults to 30 days. JPEGs are re-encoded and PDFs are kept as submitted. Other check data, including redacted evidence and model-call metadata, remains until deletion.
- Transcription removes its input after execution. Queued recordings are cancelled on timeout. Successful delivery clears the transcript. The hourly sweep also clears abandoned speech responses older than five minutes.
- Deletion from the submitting browser removes the check, linked evidence, appeals, complaint events, model calls, job, uploads and check audio. A busy check returns 409 and can be retried. New anonymous deletion audit entries omit the check ID. Existing immutable staff audit entries are retained.
- The phone can store up to five recent completed results. Local raw previews require opt-in. The deletion token belongs to that browser. Clearing browser storage loses the token. Copies in another browser or an exported file remain under their recipient’s control.

## Accessibility (WCAG 2.2 AA)
- **Automated scan:** `node web/scripts/a11y.mjs <url>` runs axe-core on 17 pages in both themes, with 0 violations on 2026-11-16.
- **Layout and targets:** `scripts/screens.mjs` checks 360px and 1440px, Bangla and English, light and dark, for overflow, clipped text and touch targets under 48px. All pages pass.
- **Keyboard:** skip links, a visible 2px focus outline, `aria-current`, sortable table headers with `aria-sort`, and live regions for step progress, toasts and errors. The graph has a list-view equivalent.
- **Still needed:** a manual screen-reader pass (TalkBack with a Bangla voice) [FILL IN].

## Performance on low-end phones
Compressed first-load JavaScript (`node web/scripts/measure.mjs`):

| Page | JS (gzip) | Budget |
|---|---|---|
| Home | 148 KB | ✓ within 150 KB |
| About | 143 KB | ✓ |
| Check, upload | 171 KB | ✖ 21 KB over |
| Check, result | 172 KB | ✖ 22 KB over |
| Coach | 164 KB | ✖ |
| Passport | 171 KB | ✖ |
| Verify | 162 KB | ✖ |

About 130 KB of every page is the React and Next.js runtime. The dashboard, charts (Recharts) and graph (d3-force) load only on staff pages.

Fonts are about 150 KB on the first visit, then cached. Photos are compressed in the browser to about 300 KB before upload.

Note on slow-network browser timings: on the build machine, the antivirus web shield (ESET) decompresses browser traffic, so browser-measured transfer sizes there are about 2.6× too large. Byte counts above are measured directly with gzip.
