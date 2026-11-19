# JachaiPath project review and results

Updated 19 November 2026 for the **20 November 2026** event in Dhaka. Implementation was authorized after the initial audit.

## Event build

The International Jobs Dataset employment-type model trained on 8,994 listings, achieved 80.7% accuracy and 0.636 macro F1 on 7,496 held-out listings, and serves predictions on the [local model demo](http://127.0.0.1:13121/docs). Both language homepages and the CPU API health check returned HTTP 200. [Results and sample input](docs/showcase/README.md)

The [showcase report and sample uploads](docs/showcase/README.md) record the new dataset runs. The real CPU pipeline matched all 32 synthetic text verdicts and 27 of 28 image verdicts. The wording candidate found only 7 of 125 fraudulent EMSCAD test ads. The showcase continues to use the existing rules. A spoken Bangla answer, text, JPEG, text PDF and scanned PDF all reached the appropriate CPU API endpoints.

Five owner-supplied offer-letter screenshots were reserved for local evaluation and masked before submission. The CPU pipeline returned Could not verify on all five. It recovered the salary amount on two, and supplied no unsupported fee or RL number. The screenshots provide no independent fraud labels. All 79 isolated API tests passed with the updated OCR code.

The release rehearsal uses the bilingual web app, FastAPI, PostgreSQL and a separate background worker with deterministic model fixtures. The existing CPU stack remains a separate environment. The starting source revision was `f643272` with local modifications. The initially observed CPU web, API, worker, llama.cpp and database image IDs began with `2fbbfe7818e1`, `7e7e43d5c89b`, `742f3161718f`, `5b43086e3ba7` and `81e77a483348` respectively.

| Area | Implemented in this build |
|---|---|
| Offer privacy | A new check returns a private deletion token to the submitting browser. Shared links contain only the read capability. Deletion handles busy, unavailable and already-deleted results and removes linked rows, files and audio. Older checks retain their original capability behavior. |
| Processing | Terminal job payloads are scrubbed. Speech requests have a deadline. Workers recover abandoned jobs periodically. The polling screen offers retry after two minutes. The backend exposes queue age and a separate required-task readiness endpoint. |
| Shared phones | Saving a raw preview requires an explicit choice. Offline saved verdicts open through a generic shell. Staff resources reload across identity changes and sign-in failures have a retry path. |
| Coach and credentials | Recorded answers have explicit consent, local review and a send action. The user confirms an option after transcription and the server scores it. The demo passport checks revocation with the issuer API, and real-mode issuance is disabled. |
| Worker website | The bilingual home, upload guidance, appeal reference lookup and sharing feedback have been revised. Complaint drafts remain editable by the worker. |

Verification results follow the build checks below. For reproduction see [Deployment](docs/DEPLOYMENT.md). The work order and remaining gates are in [Roadmap.md](Roadmap.md) and [TODO.md](TODO.md).

## Initial audit snapshot

The following inventories, runtime table and findings describe the existing CPU stack and source **before implementation on 19 November**. Their completion concerns explain why the changes above were made. The historical model scores use separate evaluation artifacts.

## Frontend inventory

| Area | Implementation and behavior | Completion concern |
|---|---|---|
| Framework | Next.js 16.4.6 App Router, React 19.3, TypeScript, Tailwind v4, Radix/shadcn components | Read the installed Next.js guides required by web/AGENTS.md before code changes; verify a fresh production build |
| Public routes | /[lang] home; /check; /check/[id]; complaint and appeal subpages; /coach and /coach/[trade]; /passport; /verify; /about; /offline | Make the offer-check journey the release priority |
| Staff routes | /officer dashboard, agencies, network, appeals; /admin rules, users, audit, permissions, settings; staff sign-in/reset | Validate all four staff roles in the release image |
| Localization | /bn and /en URL routing, common dictionaries plus area dictionaries, local digit/date/money helpers, bundled Bengali and Latin fonts | Manual Bangla content and screen-reader review still needed |
| Visual system | Civic blue, semantic three-verdict colors, light/dark tokens, spacing/type/motion utilities in web/app/globals.css | Refine hierarchy and density; fresh viewport and contrast evidence needed |
| Upload | web/components/check/upload-flow.tsx: consent, camera/gallery/PDF/text, drag/drop, image compression, local preview, keep-file option | Exercise malformed/oversized input and slow/repeated submissions |
| Processing | check-view.tsx polls every 700 ms with bounded retries after request failures; six progress steps and announcements; cached result fallback | A permanently queued job has no overall UI deadline |
| Result/evidence | Verdict, source cards, extracted fields, missing information, fee comparison, editable complaint, share, image download, appeal and delete | Delete catches every server error and still says deleted; shared capability links also permit deletion |
| Audio | hooks/use-speech.ts and verdict/coach components already request server audio, then fall back to a phone voice | No complete CPU audio cache; no bounded wait/cancel UX for slow server synthesis |
| Coach | Ten unofficial electrician questions from API; history/readiness stored locally | Answer selection and scoring remain client-side; voice uses browser SpeechRecognition, not the server answer/STT endpoint |
| Passport | Demo ES256 selective-disclosure credential, QR presentation, signature verification via Web Crypto and JWKS | Browser verification does not check server revocation; real issuer trust is absent |
| Offline/PWA | manifest, web/public/sw.js, five saved results and local previews in lib/client-store.ts | Navigation caching has no staff/private-page exclusion; local raw previews need explicit shared-phone controls |
| API boundary | lib/api/client.ts, http.ts, types.ts; same-origin /api rewrite; typed errors and most API calls | Add typed server coach answer/status calls; audio currently uses URL strings directly |
| Data/session state | use-resource.ts keeps a module-level memory cache; StaffProvider fetches identity and permissions | No cache reset on sign-out; non-401 identity failures can leave an indefinite fallback |
| Administration | Rules, source metadata, version/history, users, audit and settings | Rule payloads currently require raw JSON editing; use table-specific forms for civic staff |

Primary locations: [web/README.md](web/README.md), [API client](web/lib/api/client.ts), [HTTP adapter](web/lib/api/http.ts), [design tokens](web/app/globals.css), [service worker](web/public/sw.js).

## Backend inventory

| Area | Implementation and behavior | Completion concern |
|---|---|---|
| HTTP application | FastAPI app/main.py, public/staff/staff_auth/admin routers, validation and security headers | Readiness currently returns HTTP 200 and status ok when DB works even if required worker/tasks do not |
| Storage | SQLAlchemy models; PostgreSQL Docker service, SQLite development; Alembic baseline and model/jobs migration | Fresh migration/rollback and production restore evidence needed |
| Persistent work | app/jobs.py and worker.py queue/claim jobs; PostgreSQL SKIP LOCKED; heartbeat; inline development mode | Stale-job recovery runs at worker startup only; retry/idempotency/cancellation need coverage |
| Reading/extraction | pipeline/reading.py, runner.py, extract.py: document/ad routing, OCR second read for missing key fields, regex then schema-constrained grounded LLM fill | Broader real phone-photo evaluation required |
| Decisions | pipeline/tools.py and verdict.py: licence, cost, route, wording; high signal -> High-risk signals, missing -> Could not verify, otherwise Verified | Source authority, validity and freshness need reviewed operational policies |
| Evidence | Versioned rule/source snapshots, reasons, extracted values, model calls and timings | Keep original evidence immutable when an appeal is decided; explain reviewed outcome separately |
| Privacy | Text redaction, keyed phone hashes, file deletion, JPEG metadata removal, hourly retention sweep | Job payloads retain raw pasted text and STT results retain transcripts; check deletion does not purge jobs/model-call references |
| Kept files | Optional JPEG or PDF under API persistent volume | PDFs are copied unchanged; review metadata/retention and deletion during running jobs |
| Speech | Public verdict/question audio endpoints; STT answer endpoint accepts choice or recording, transcribes and scores | STT waits up to 90 s; request path unlinks the recording even when external work is still pending |
| Authentication | scrypt passwords, httpOnly sessions, OTP/reset codes, SMTP or development outbox | Production mail transport/auth configuration and actual delivery require verification |
| Authorization | Default-deny RBAC, route guard, server permission checks, four staff roles plus public access | Worker capability URLs expose read/delete to every link holder; separate destructive authority if links are shared |
| Audit | Append-only triggers and chained entries; rule/user/appeal actions logged | Restore/integrity checks and concurrent-write behavior need release validation |
| Rules/source data | Versioned rule rows; imported agency snapshot; seed_rules fills only empty tables | Existing DBs do not refresh by replacing JSON or turning demo mode off |
| Officer tools | Database aggregates, trends, agency drilldown, related-ad graph/list, appeal decisions, aggregate CSV | Confirm period consistency, large-data behavior and review outcomes in E2E |
| Passport | app/passport.py demo issuance, signature verification, revoked-credential table | Demo issuance endpoint has no real-mode guard; no production issuer lifecycle |
| Rate limits | In-memory sliding windows per process | Single API process only until shared storage is introduced; validate trusted forwarded-IP handling |
| Operations | Docker web/API/worker/llama.cpp/PostgreSQL, model profiles, setup/demo/train/eval scripts | No .github/workflows CI directory; Makefile assumes sh/sed/curl and GNU make |

Primary locations: [main](api/app/main.py), [public endpoints](api/app/routers/public.py), [jobs](api/app/jobs.py), [pipeline](api/app/pipeline/runner.py), [models](api/app/models.py), [Compose](docker-compose.yml).

## End-to-end contracts

1. The browser sends multipart POST /api/v1/checks with exactly one file, text or sampleId and explicit consent. The API validates it, creates a check, enqueues a job and returns HTTP 202 with checkId.
2. The worker reads the input, redacts detected identifiers, extracts grounded fields, runs deterministic rules, stores evidence and updates progress. Temporary input is normally removed; optional kept files live in the persistent API volume.
3. The frontend polls GET /api/v1/checks/{id}, renders evidence and caches the last five finished results on the phone. Read-aloud uses GET .../audio with phone-voice fallback.
4. Complaints are locally editable drafts, not verified external submissions. Appeals return a reference; authorized reviewers record a decision. The automated verdict is not rewritten by that decision.
5. Staff cookies travel through the same-origin Next rewrite; the API enforces roles. Proxy cookie presence is only an initial route guard.
6. The server coach answer endpoint exists at POST /v1/coach/trades/{trade}/questions/{question}/answer, but the current coach component does not call it.

## CPU runtime at the initial audit

| Check | Observed result |
|---|---|
| docker ps | Five containers running: web, API, worker, llama.cpp and PostgreSQL; four report Docker healthy, worker has no Docker healthcheck |
| GET http://localhost:3000/bn | HTTP 200 |
| GET http://localhost:3000/en | HTTP 200 |
| GET /api/health | HTTP 200; DB true; demoMode true; profile cpu; external worker alive |
| Document OCR | Tesseract 5.5.0 ben+eng available/loaded |
| Ad OCR | EasyOCR bn+en available/loaded |
| Extraction | Qwen3.5-4B Q4_K_M via llama.cpp available/loaded |
| Embeddings | multilingual-e5-small available/loaded |
| STT | Bangla Whisper CTranslate2 available, not loaded at the instant of the health check |
| TTS | unavailable: no cached clips |
| Classifier | model available; held-out precision 0.893; usable false |
| GET /api/v1/coach/trades | HTTP 200; one demo electrician trade, ten questions |
| node web/scripts/check-copy.mjs | PASS; 207 scanned files |
| TypeScript tsc --noEmit --incremental false, from web/ | PASS using existing generated Next types; not a fresh next typegen/build |
| ESLint without cache, from web/ | PASS |

These observations confirm availability, not completion of every browser journey or production readiness. No new check/appeal was submitted and no account, rule or running service was modified.

## Model and evaluation results already on disk

### Offer-check evaluation

[GPU report](docs/EVALUATION.md): 32 synthetic text items and 28 rendered images, zero real photos.

| Measure | GPU-labelled report | CPU-named report artifact |
|---|---|---|
| Text verdict matches | 32/32 | 32/32 |
| Image verdict matches | 28/28 | 26/28 |
| Image high-risk precision / recall | 100% / 100% | 100% / 87% |
| Image OCR character error rate | 0.9% | 6.1% |
| Image licence match | 21/22 | 19/22 |
| Image latency median / p90 | 818 / 1745 ms | 7536 / 9730 ms |
| Prompt-injection verdict unchanged | 2/2 | 2/2 |

**Provenance limitation:** [EVALUATION_CPU.md](docs/EVALUATION_CPU.md) identifies its profile as gpu and reports no vision projector; it is not a cleanly attributable CPU benchmark. Preserve its numbers as historical artifacts and rerun with correct configuration. The previous root summary rounded GPU image median to 0.9 s; the report records 818 ms.

The same developer wrote the rules and synthetic cases. The GPU OCR second-read change followed errors observed on this set, so subsequent scores are optimistic. No current report demonstrates accuracy on real migrant job offers. No synthetic result is Verified while the cost ceiling remains unverified.

### Speech

| Saved report | Data | Recorded result | Practical limitation |
|---|---|---|---|
| [FLEURS](docs/EVALUATION_STT.md) | 200 Indian Bengali read-speech clips, 44.3 min | WER 17.7%, CER 5.8%; median transcription 0.79 s; load 8.8 s | Not Bangladeshi phone answers; per-clip timing excludes model load |
| [Regional dialects](docs/EVALUATION_STT_DIALECTS.md) | 190 Bangladesh dialect clips across five regions, 5.8 min | WER 71.2%, CER 49.4%; median 0.20 s; load 12.8 s | Standard-Bangla references count dialect variants as errors, but measured performance is insufficient to claim reliable voice answers |

Dialect WER by report: Barishal 55.9%, Chittagong 82.6%, Noakhali 82.0%, Rangpur 77.0%, Sylhet 58.4%. Tap answers and transcript confirmation are necessary until target-user evaluation supports voice operation.

A dialect fine-tuning script and printed-page OCR evaluation script exist in the working tree. No EVALUATION_STT_FINETUNE.md or EVALUATION_OCR.md output exists at review time; neither improvement is claimed completed.

### Classifier: correction to the previous summary

[docs/classifier-metrics.json](docs/classifier-metrics.json) records training on 518 examples from mendeley_financial_scams_v2.jsonl: 309 high-risk and 209 ok, split 310/104/104. This is general financial-message data, not a representative migrant job-offer set.

- Validation precision / recall / F1: 91.1% / 82.3% / 86.4%.
- Test precision / recall / F1: 89.3% / 80.6% / 84.7%.
- Synthetic job-offer veto: 22 items, precision 50%, recall 8.3%, one false positive.
- The live health check correctly reports usable false: test precision is below the 90% floor and the job-offer veto also fails.

The old statement that no model was trained is therefore outdated. There is no saved evidence of completed neural-model fine-tuning in this review. Existing extraction/OCR/STT evaluation reports predate or omit this classifier state and must be rerun for the final release.

## Data and civic trust

The local imported agency snapshot contains 2,852 rows, dated 2026-11-19, with zero verified rows. Import code and real-mode seeding exist. Authority and reuse have not been independently verified in this review.

The stored Saudi ceiling is Tk 165,000 and remains unverified; this is a project data value, not a verified legal statement. Route advisories, exchange rates and complaint references also need source review. No source was marked verified or externally contacted.

Important operational limitation: seed_rules returns when any rule rows already exist. Changing JP_DEMO_MODE to false neither removes existing demo accounts/history nor reloads the imported snapshot. A public deployment needs a fresh production database or a specifically reviewed migration/update process.

## Prioritized findings

| ID | Priority | Finding and evidence | Required outcome |
|---|---|---|---|
| F01 | P0 | verdict-view.tsx removeData catches failures, clears local data and displays deletion success | Accurate server deletion acknowledgement and retry |
| F02 | P0 | jobs payload stores original text; STT job.result stores transcript; deletion removes neither jobs nor model-call references | Documented lifecycle, payload scrubbing and complete erasure |
| F03 | P0 | sw.js caches every successful same-origin navigation; useResource cache persists across sign-out | Public-only page caching and staff cache invalidation |
| F04 | P0 | jobs.requeue_stale is called only at worker startup; check UI polls indefinitely while queued | Periodic recovery, safe retries, queue deadline/status |
| F05 | P0 | health status/HTTP success depends on DB rather than required worker readiness | Separate liveness/readiness and monitored task availability |
| F06 | P0 | Official-source rows/cost ceiling unverified; seed refresh only on empty DB | Reviewed sources, validity/freshness handling and audited refresh |
| F07 | P1 | Coach component bypasses existing server answer endpoint | Typed server integration and confirmable voice transcript |
| F08 | P1 | CPU TTS unavailable; server playback already implemented | Complete fixed-sentence cache and bounded fallback UX |
| F09 | P1 | Browser credential verification omits revocation; demo issuer callable in real mode | Clear demo boundaries and issuer/status controls |
| F10 | P1 | CPU-named report says gpu; data README still says empty despite 518 examples | Reproducible reports and reconciled documentation |
| F11 | P1 | StaffProvider has no useful non-401 failure state; admin rule data is raw JSON | Retry/error UX and validated field forms |
| F12 | P1 | SMTP is minimal; forwarded IPs trusted broadly; limiter per process; no CI | Tested mail/proxy boundaries, CI and deployment runbook |

F03 identifies missing cache exclusions/invalidation; it does not assert that staff API JSON is currently cached by the service worker (it is not). F02 identifies retained sensitive input and lifecycle gaps; no external disclosure was observed.

## Remaining release gates

- The mock event environment supports the local rehearsal. A release-version run of actual phone photos and scanned PDFs with the CPU models is still required for a pilot.
- The CPU profile lacks complete Bangla speech clips. Representative worker recordings and listener review remain pending.
- The imported agency records and cost ceilings still need source review. Real-offer accuracy is unknown.
- Public hosting, an operational owner, mail delivery, release backup/restore, handset accessibility and a partner pilot remain open.
