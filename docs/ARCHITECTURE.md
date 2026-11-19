# Architecture

```
 Worker's phone (PWA, Bangla first)            Officer's desktop
 ┌──────────────────────────────┐              ┌──────────────────────────┐
 │ Next.js web app  (web/)      │              │ same app, /officer /admin│
 │  - compresses photo ≤1600px  │              │  - role-aware screens    │
 │  - keeps preview on phone    │              │  - charts, graph, tables │
 └──────────────┬───────────────┘              └────────────┬─────────────┘
                │  same-origin /api/*  (Next rewrite)       │  httpOnly session cookie
                ▼                                           ▼
        ┌──────────────────────────── FastAPI (api/) ───────────────────────────┐
        │ public:  POST /v1/checks → background job → GET /v1/checks/{id} (poll)│
        │ staff:   /v1/staff/*  (Officer, Reviewer)   admin: /v1/admin/*        │
        │                                                                        │
        │  read ──► redact ──► extract ──► licence ─► cost ─► route ─► wording   │
        │  (OCR)    (IDs,     (patterns;   (decision tables L, C, R, T)          │
        │           phones)   LLM optional)          │                           │
        │                                            ▼                           │
        │                       verdict (table V) + evidence record              │
        └───────────────┬────────────────────────────────────────────────────────┘
                        ▼
              PostgreSQL / SQLite: checks, evidence_records, rule_rows (versioned),
              rule_versions, agencies, appeals, complaints, users, roles,
              permissions, sessions, otp_challenges, audit_log (append-only),
              model_calls, settings, revoked_credentials
```

## Components

| Part | Where | Notes |
|---|---|---|
| Web app | `web/` | Next.js 16 App Router, TypeScript, Tailwind v4, shadcn/ui. Language in the URL (`/bn`, `/en`). PWA with a hand-written service worker. |
| API | `api/app/` | FastAPI. One process runs checks in a small thread pool (`JP_SYNC_CHECKS=1` runs them inline for tests). |
| Rules engine | `api/app/pipeline/` | `extract.py` (fields), `tools.py` (L, C, R, T), `verdict.py` (V), `messages.py` (all reasons), `runner.py` (orchestration + evidence record). |
| Privacy | `api/app/privacy.py` | Redaction of ID, passport and phone numbers before storage and before any model call. Phone numbers become keyed hashes (for linking ads) plus the last two digits. |
| Access | `api/app/security.py`, `rbac.py`, `audit.py` | scrypt passwords, hashed session tokens, optional email codes, default-deny permission matrix, append-only hash-chained audit log. |
| Data | `data/` | Versioned seed files: one folder per country, plus the rule tables. Loaded into `rule_rows` on first start. |
| Evaluation | `api/eval/` | Golden set + harness writing `docs/EVALUATION.md`. |

## Model choices

| Job | Choice | Why |
|---|---|---|
| OCR | Tesseract 5 with `ben` + `eng` (installed in the Docker image) | Open source, runs on CPU, has a Bangla model. Accuracy on real phone photos is **not yet measured**. |
| Field extraction | Deterministic patterns; optional small open-weight LLM through Ollama (`JP_LLM_URL`) with a strict JSON schema | Patterns run offline on a 16 GB CPU machine and are explainable. The LLM may only fill fields the patterns missed, and only with values that literally appear in the text. |
| Decisions | Plain code + versioned rule tables | Rule 2: code decides. |
| Explanations | Fixed bilingual templates | Explanations can only contain evidence-record facts. |
| Text to speech | The phone's own voice (Web Speech API, `bn-BD`) | Works offline on phones that have a Bangla voice; tells the user plainly when they don't. A server Bangla TTS endpoint is future work. |
| Credential | W3C VC Data Model 2.0, secured as SD-JWT with ES256 | Selective disclosure; signature checked in the browser with Web Crypto. |
| Ad linking | Keyed hash of phone numbers; 64-bit SimHash of the redacted text | Links ads without storing phone numbers or raw text. |

## Failure paths

| Failure | Behaviour |
|---|---|
| Blurry or unreadable photo | "Could not verify" with the reason and what to do |
| OCR not installed | "Could not verify: reading text from photos isn't switched on"; the paste-text option still works |
| LLM down or invalid output | Retried once, then the field stays unknown. Patterns already ran. |
| Background job crashes | Check marked `failed`; the image is deleted anyway; the worker sees "try again" |
| API unreachable | The web app shows the offline or error state with retry; finished results are cached on the phone |
| Rate limit hit | HTTP 429 with `Retry-After`; the worker sees "too many tries" |

## What is mocked or demo

See [REAL_VS_MOCK.md](REAL_VS_MOCK.md).
