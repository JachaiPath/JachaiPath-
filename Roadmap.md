# JachaiPath completion roadmap

Updated: 2026-11-19 (Asia/Dhaka). Scope: the existing JachaiPath civic-service website for Bangladeshi migrant workers, families, officers and reviewers.

The project owner authorized implementation on 19 November. The event is **20 November 2026 (Asia/Dhaka)**. The event target is a local bilingual demonstration. No public host, budget, pilot partner or named operational owner has been supplied.

Start the rehearsal with a sample offer, inspect its evidence, open a complaint draft, file an appeal and delete the check from the submitting browser. Coach practice and the demo passport are supplementary. The executable fallback uses the mock model profile, a real PostgreSQL database, the API and a separate worker. The CPU stack is a separate reading-model target.

## Implementation on 19 November

- Rehearsed the real CPU model pipeline, including native and scanned PDFs, a rendered Bangla offer and a spoken coach answer. Follow the [dataset run and showcase inputs](docs/showcase/README.md). The next data milestone is independently labelled, consented worker offers and phone photos.

- Added private deletion authority for new checks, queue cleanup, worker recovery and required-task readiness. Enabled opt-in previews and offline access to a saved verdict without caching the private result URL.
- Connected coach answers to server scoring and speech transcription with consent and confirmation. Added staff session recovery, appeal lookup improvements and credential status checks.
- Updated the bilingual home and upload instructions. Continue Phase 3 with the staff rule editor, mobile accessibility and performance measurements.
- The release targets are a ready core worker, a completed sample in 30 seconds, all four staff roles passing permission checks and at most 150 KiB of first-load compressed JavaScript per public page. Record observations and deviations in [Result.md](Result.md). The task state is in [TODO.md](TODO.md).

## Product outcome

A worker can check an overseas job offer before paying, understand the evidence in Bangla or English, hear the explanation where audio is available, prepare a complaint, request review and reliably delete their data. Staff can maintain sources, inspect aggregate patterns and decide appeals with clear role boundaries.

Keep the existing rules: exactly three verdicts (Verified / Could not verify / High-risk signals); models read and extract, written rules decide; uncertain sources remain labelled; worker access stays free and anonymous. A polished interface must make uncertainty understandable.

## Starting baseline before implementation

- Next.js 16.4.6 / React 19.3 frontend with worker, officer and admin routes; bilingual dictionaries, design tokens, responsive controls, offline result storage and a service worker.
- FastAPI / SQLAlchemy backend, PostgreSQL in Docker, SQLite for local development, two Alembic migrations, persistent jobs and a separate model worker.
- Five running containers observed. Both language homepages and public coach listing return HTTP 200. CPU worker and its reading/extraction/embedding tasks report available.
- Verdict and coach server-audio playback is already wired in the web app. The running CPU profile has no cached audio; the existing GPU setup requires gated TTS access.
- Server speech-to-text and answer scoring exist, but the coach UI still uses browser speech recognition and client-side scoring.
- A classifier has been trained on 518 general financial-message examples. It is blocked from affecting verdicts: test precision 89.3% is below 90%, with a false positive in the synthetic job-offer veto set.
- 2,852 imported agency rows exist, all unverified. Real phone-photo accuracy and a worker pilot remain unproven.
- Current copy, TypeScript and lint checks pass. Previously recorded API/browser results require a fresh release run.

## Phase 0 — Confirm scope and record the baseline

Priority: P0. Lead: project owner + engineering. Dependencies: user consent before implementation.

Work: agree on the worker-check journey as the release core; classify coach and passport as supplementary/demo unless their separate gates pass. Record the working tree, image versions, configuration names, model revisions and evaluation provenance. Keep existing local changes intact. Confirm event date, accountable owners, target host and resource budget without inventing them.

Done when: consent is recorded, owners and release scope are assigned, current code/image differences are understood, and every open item in TODO has a clear next action.

## Phase 1 — Correctness, privacy and recovery

Priority: P0. Lead: backend + frontend. Depends on Phase 0.

- Fix deletion feedback: only claim server deletion after confirmation; expose retry for failed/offline deletion.
- Define and implement deletion/retention across check records, raw job payloads, speech transcripts, model-call references, temporary files, kept files, audio and local previews/caches. Handle queued/running checks safely.
- Restrict service-worker page caching to approved public pages; clear staff resource caches on session changes; prevent stale staff data appearing on shared devices.
- Recover stale jobs periodically; make repeated execution safe and cancel/deadline expired STT work without deleting a file a queued worker still needs.
- Add meaningful readiness reporting. A database-only HTTP 200 must not imply that a worker or required reading task is ready.
- Exercise worker restarts, timeouts, deletion during processing and unavailable models with focused regression tests.

Done when: no deletion action falsely reports success; deleted/expired input cannot survive in queued work or caches; retry/restart tests produce one consistent outcome; an unavailable worker is visible to operators and understandable to users.

## Phase 2 — Complete frontend/backend integration

Priority: P0/P1. Lead: frontend + backend. Depends on Phase 1.

- Add typed coach answer and credential-status operations to the API boundary, with input validation and suitable timeouts.
- Record coach audio with explicit microphone consent, submit to server STT, show the transcript and allow correction/option confirmation before scoring. Keep tap answers available on every device.
- Use server scoring for tapped and recorded answers. Browser recognition may remain an explicit fallback with clear disclosure.
- Retain existing server-first audio playback; add loading/cancel/error handling and a bounded fallback when audio generation takes too long.
- Make staff session failures and expiry show retry/sign-in states instead of an indefinite skeleton.
- Give workers an accessible appeal status/decision view. Distinguish the original automated evidence from the reviewed outcome.
- Keep credentials visibly demo-only until issuer trust, status/revocation and operational ownership are implemented.

Done when: all visible actions have a functioning backend or a clearly explained local/demo behavior; microphone denial, unsupported recording, 409 audio, 429, 503, slow requests and expired sessions have usable recovery paths.

## Phase 3 — Civic interface quality

Priority: P1. Lead: frontend/design + Bangla content reviewer. Can overlap Phase 2 after shared contracts stabilize.

Refine the existing civic blue design system, typography and spacing instead of replacing a functioning app. Focus on:
- Home: one prominent check action, a short explanation, clear privacy/source limits and labelled samples.
- Upload: camera/gallery/PDF/text choice, readable consent, compression/preview feedback and actionable validation.
- Results: a clear verdict, reasons and missing evidence, source freshness, fee comparison, read-aloud and next steps; keep detailed evidence expandable.
- Staff: useful empty/error states, consistent filters, agency evidence, accessible linked-ad list, reviewer decisions and export feedback.
- Rule administration: labelled fields and validation for each table, version comparison and change notes instead of requiring staff to edit raw JSON.
- Bangla/English parity, readable Bangla line spacing, 48 px interaction targets, keyboard navigation, reduced motion, light/dark themes and narrow screens.

Done when: browser flows pass in both languages; screenshots at 360 and 1440 px show no clipping/overflow; axe reports no serious/critical issues; manual TalkBack and keyboard review pass; current bundle sizes and slow-network results are recorded against agreed budgets.

## Phase 4 — Source and model readiness

Priority: P0 for public-use source gates; P1 for model improvements. Lead: data/source reviewer + ML. Can overlap Phases 1–3.

- Confirm agency-source authority, permitted reuse, licence validity handling and refresh cadence. Keep all imported rows unverified until supported.
- Obtain original cost-ceiling evidence, official route advisories and working complaint-channel references; record scope, dates, reviewer and expiry/recheck policy.
- Add an idempotent, audited update path for existing databases. Replacing seed JSON or turning demo mode off does not refresh populated tables.
- Obtain permitted TTS access, build the fixed-sentence cache, verify complete warning coverage and test pronunciation with Bangladeshi listeners. Keep visible fallback behavior where access is unavailable.
- Collect a consented, anonymised job-offer set; deduplicate before splitting, use independent labels and hold out phone photos. Report precision, recall, abstention and error by input/language.
- Treat the 71.2% dialect WER as a release concern for voice answers. Benchmark worker recordings with model load/queue time included. Review the proposed fine-tuning script and evaluate a frozen held-out set before enabling any alternative.
- Keep the general financial-message classifier inactive until it passes the configured precision gate and job-domain evaluation. Do not lower the gate merely to activate it.
- Preserve evaluation artifacts separately by actual profile, dataset version and model revision; resolve the CPU report's GPU label before presenting a CPU/GPU comparison.

Done when: each enabled source has traceable authority and freshness; no synthetic score is presented as field accuracy; TTS covers all spoken warnings or has an honest fallback; voice/classifier capability is enabled only within measured limits.

## Phase 5 — Deployment and release rehearsal

Priority: P1, required before public pilot. Lead: operations + security + QA. Depends on core Phases 1–4 gates.

- Use a fresh production database/volume; confirm that demo users, histories, rules and issuance cannot leak into public operation. Preserve the existing demo environment.
- Supply a Windows-friendly runbook with exact profile-specific Compose commands. Check disk/RAM/GPU/model paths; do not carry forward old free-space estimates.
- Configure TLS, secure cookies, trusted proxy boundaries, mail delivery, secrets, key rotation, source refresh ownership, monitored readiness and log redaction.
- Exercise SMTP login/reset delivery, backup/restore of database and signing keys, migration/rollback, worker loss and unavailable models.
- Add CI for web checks/build and isolated API tests; repeat browser flows, accessibility, viewport and performance checks on the release image.
- Keep rate limiting to one API process until a shared limiter is implemented and tested.
- Rehearse the demo with a backup recording, clear demo labels, current results and a known local/mock fallback.

Done when: a clean checkout starts with documented commands; core photo/PDF/text checks complete with evidence; role boundaries and recovery pass; restore has been demonstrated; release evidence is attached; remaining pilot limitations have named owners.

## Release decision

An executable demo is achieved when the stack starts reproducibly and the complete core journey passes, including failures and deletion. A public civic pilot additionally requires reviewed sources, privacy/recovery fixes, operational readiness, real-user usability testing and honest model limits. Coach and passport may ship as labelled demonstrations while their separate gates remain open.

## Later, after a successful pilot

Additional destinations from verified sources; partner/NGO tenancy; messaging channels; real credential issuers; WebAuthn; shared rate limits and multiple workers/API instances after load tests. These are excluded from the initial completion scope.
