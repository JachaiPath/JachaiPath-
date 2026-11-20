# JachaiPath completion TODO

Prepared: 2026-11-19 (Asia/Dhaka).
Implementation authorized on 19 November. Event on **20 November 2026 (Asia/Dhaka)**. The local, bilingual demo is the rehearsal target.
Read [Result.md](Result.md) for evidence and [Roadmap.md](Roadmap.md) for phase gates.

Unchecked boxes are pending work, including features that exist but still need integration or release validation. Individual owners, public hosting and the pilot partner are unassigned. Suggested responsibility is shown in each group.

## Review completed

- [x] Inspect worker/officer/admin frontend routes, API client, speech, storage and service worker.
- [x] Inspect public/staff/admin backend, queue/worker, rules, privacy, model adapters and seed behavior.
- [x] Compare roadmap/results against saved model/evaluation artifacts and imported data.
- [x] Check running service status, both language homepages, API health and coach listing.
- [x] Run copy check, read-only TypeScript check and ESLint successfully.
- [x] Prepare current results, canonical roadmap and this completion checklist.

## Phase 0 — Consent and scope (project owner + engineering)

- [x] A01 Record user consent before application changes, training, builds or deployment work.
- [ ] A02 Confirm event date, named owners, target environment, resource budget and primary demo journey.
- [ ] A03 Record current source/image/config/model versions and preserve existing uncommitted work.
- [x] A04 Agree on core release scope: worker check, evidence, complaint draft, appeal and deletion; assign separate coach/passport gates.
- [x] A05 Establish release evidence storage and measurable latency, availability and payload budgets.

The user confirmed the date. Engineering proceeded against the local demo. A02 still needs the owner, budget, partner and hosting decisions. A03 has the source baseline and local image identifiers. Exact upstream model revisions remain open.

## Phase 1 — P0 privacy, correctness and recovery (backend + frontend)

- [x] B01 Fix deletion UI so network/offline/5xx errors cannot produce a server-deletion success message (F01).
- [x] B02 Scrub completed/failed job payloads; define retention for pasted input, STT transcripts, model logs, files, audio and audit references (F02).
- [x] B03 Make deletion cancel or safely coordinate queued/running jobs and purge relevant persisted/local data; test deletion during processing and after failure (F02).
- [x] B04 Exclude staff/private navigations from service-worker caching, remove old cached copies, clear resource caches on sign-out/user change and add shared-phone preview controls (F03).
- [ ] B05 Add periodic stale-job recovery, retry-safe writes, queue age/deadline reporting and UI recovery for permanently queued work (F04).
- [x] B06 Add required-task readiness reporting and a worker healthcheck; retain separate process/DB liveness semantics (F05).
- [x] B07 Make STT timeout/cancellation own the recording lifecycle so queued work is not handed a deleted input (F04).
- [x] B08 Review shared result links and separate destructive deletion authority from shareable read access without adding mandatory worker accounts.
- [ ] B09 Add focused regression tests for failed/offline deletion, payload cleanup, cache/session isolation, worker restart, stale jobs and unavailable required tasks.

B05 and B09 have stale-job, failure, timeout and unavailable-task regression coverage. A live worker interruption during an active upload and a sustained backlog still need rehearsal.

## Phase 2 — Integration (frontend + backend)

- [x] C01 Extend API interfaces/types with coach answer/scoring and credential-status contracts; align timeout/error responses with server jobs.
- [x] C02 Replace coach client-only scoring with server scoring for tapped answers (F07).
- [x] C03 Add supported-format microphone recording, explicit consent, recording limits, upload/cancel and server transcription.
- [x] C04 Show heard text, allow correction/option confirmation and retain tap fallback for permission denial, silence and unrecognized dialect speech.
- [ ] C05 Add audio loading/cancel/deadline handling around existing server-first playback; test missing clips, offline operation and absent phone voices (F08).
- [x] C06 Show staff retry/error/session-expiry states and invalidate stale staff state after account changes (F11).
- [x] C07 Surface appeal reference, status, decision note and reviewed outcome while preserving original automated evidence.
- [ ] C08 Enforce demo credential boundaries; add issuer/status/revocation checks before presenting a real credential as valid (F09).

C05 has a bounded audio startup fallback. Missing voice and device behavior still need handset testing. C08 has a real-mode issuance guard and server revocation checks. Real issuer trust and ownership remain open.

## Phase 3 — Website quality (frontend/design + Bangla reviewer)

- [x] D01 Refine home hierarchy, primary check action, brief process explanation and labelled samples using existing design tokens.
- [ ] D02 Polish upload/preview/consent, validation, compression feedback and repeated-submit behavior.
- [ ] D03 Polish verdict hierarchy, evidence/source freshness, cost comparison, read-aloud and next-step actions.
- [ ] D04 Make complaint/share/download/appeal/delete success and failure feedback clear in both languages.
- [ ] D05 Standardize staff filters, useful empty/loading/error states, agency evidence, network list view and exports.
- [ ] D06 Replace raw-JSON rule editing with table-specific validated forms, source fields, version comparison and change notes.
- [ ] D07 Review Bangla/English parity, natural Bangla wording, fonts, long names/numbers and source labels.
- [ ] D08 Run 360/1440 px screenshot checks in both languages/themes; fix overflow, clipping and controls below the 48 px target.
- [ ] D09 Run axe plus manual keyboard/TalkBack and reduced-motion checks; record remaining issues and owners.
- [ ] D10 Measure current public-page JS/font/image budgets and slow-network behavior; optimize measured bottlenecks before adding visual effects.

Gate: worker tasks are understandable and accessible on a narrow, slow phone.

## Phase 4 — Sources and model evidence (data reviewer + ML)

- [ ] E01 Confirm imported agency authority/reuse and review validity dates, status mapping, unknown matches and snapshot age (F06).
- [ ] E02 Verify original cost-ceiling sources, route advisories and complaint references; record reviewer, scope and recheck dates.
- [ ] E03 Implement idempotent audited rule/agency refresh for existing DBs; verify additions, expiry, corrections and rollback.
- [ ] E04 Obtain authorized gated TTS access, provide the token privately in environment configuration, build the complete fixed-sentence cache and test listener comprehension.
- [ ] E05 Collect consented anonymised real job offers and phone photos; deduplicate, independently label and hold out a release test set.

Five English offer-letter screenshots are now a private field-extraction test set. The remaining collection needs Bangla worker phone photos, diverse layouts and independent claim labels.
- [ ] E06 Re-evaluate the classifier on representative job offers; keep it inactive unless its precision and job-domain veto gates pass.
- [ ] E07 Review dialect fine-tuning/splits and provenance; benchmark base versus candidate on a frozen held-out set and worker phone recordings.
- [ ] E08 Run printed-page OCR evaluation separately from real poster/phone-photo evaluation; report field and verdict errors as well as CER.
- [ ] E09 Regenerate actual CPU/GPU evaluation artifacts in separate output directories with exact profile/model/dataset/revision provenance (F10).

The [showcase report](docs/showcase/README.md) covers the EMSCAD wording candidate, regional speech sampling, printed Bangla OCR, synthetic word crops and an end-to-end CPU run. E05 still needs independently reviewed worker data. E06 still needs evidence that the candidate can find risky local offers. E08 still needs real recruitment photos.
- [ ] E10 Include queue time, cold model load and end-to-end latency in speech/offer reports; never describe synthetic accuracy as field accuracy.

Gate: enabled sources are traceable; model limits are measured and honestly reflected in the product. Token/source access and participant data may require owner action; no credentials should be committed.

## Phase 5 — Release and pilot (operations + security + QA)

- [ ] R01 Document Windows-friendly CPU/GPU/mock startup commands and inspect current disk/RAM/VRAM/model locations.
- [ ] R02 Prepare a fresh production DB/volume and bootstrap staff securely; confirm demo records, accounts and issuance are excluded from public operation.
- [ ] R03 Configure target host/domain/TLS, secure cookies, trusted proxy/IP handling, secrets and key rotation (F12).
- [ ] R04 Configure and exercise real mail delivery for OTP/reset; verify supported transport/auth settings and operational ownership.
- [ ] R05 Verify DB/files/audio/signing-key backup and restore, migration compatibility and rollback on the release version.
- [ ] R06 Monitor worker readiness, queue age, task errors, latency, source freshness and audit integrity; redact sensitive logs.
- [ ] R07 Add CI for web copy/type/lint/build, isolated API tests and reproducible smoke checks.
- [x] R08 Run the complete API suite in an isolated environment; publish collected/passed/skipped counts and reasons.
- [ ] R09 Run browser E2E for worker check/complaint/appeal/delete, coach, passport and all staff roles; cover expired sessions and denial cases.
- [ ] R10 Run actual image, scanned/text PDF and pasted-text checks against the release stack with evidence and deletion verification.

All four input paths passed on the local CPU showcase stack, including deletion and subsequent 404s. Repeat on the selected public deployment before release.

2026-11-20, live static Space (huggingface.co/spaces/kajoldebnath01/jachaipath, build 3626587; `web/scripts/static-space-check.mjs`, Edge, 360 px): sample → High-risk signals; pasted text → High-risk signals; photo (offer-letter-my.webp, in-browser tesseract.js read licence RL-D0377 and the pressure phrases) → High-risk signals; no page errors. The static Space does not accept PDFs and stores nothing, so the PDF and deletion checks still need the full app on a Docker Space or VM.
- [ ] R11 Complete profile restart/fallback, concurrent-load and rate-limit checks; use one API process until a shared limiter is implemented.
- [ ] R12 Reconcile README, PRD, DEPLOYMENT, REAL_VS_MOCK, DATA_SOURCES, MODEL_CARD, GAP_REPORT and data/labelled/README with final behavior.
- [ ] R13 Conduct target-user usability and privacy/source reviews; name support, correction, deletion and source-refresh owners.
- [ ] R14 Rehearse the judge/demo journey, record a backup, retain a labelled mock fallback and publish accurate release results.
- [ ] R15 Review phase gates and explicitly decide demo release versus limited public pilot.

## Definition of complete

- [ ] Core photo/PDF/text journeys complete on the deployed release, with evidence, honest uncertainty and verified deletion.
- [ ] All enabled civic-source and model capabilities meet their documented gates.
- [ ] Privacy, role boundaries, recovery, accessibility and representative performance checks pass with saved evidence.
- [ ] Startup, mail, monitoring, backup/restore, rollback and ownership are documented and exercised.
- [ ] All claimed results are reproducible; unresolved supplementary features remain clearly labelled with owners.

Next in order: rehearse worker interruption and backlog recovery, finish handset audio checks, then complete the staff rule editor, accessibility and page-size work. Public-pilot gates remain in Phases 4 and 5.
