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
        │ public:  POST /v1/checks → jobs table → GET /v1/checks/{id} (poll)    │
        │ staff:   /v1/staff/*  (Officer, Reviewer)   admin: /v1/admin/*        │
        │                                                                        │
        │  read ──► redact ──► extract ──► licence ─► cost ─► route ─► wording   │
        │  (OCR)    (IDs,     (regex, then (decision tables L, C, R, T)          │
        │           phones)   LLM fills gaps)        │                           │
        │                                            ▼                           │
        │                       verdict (table V) + evidence record              │
        └───────────────┬────────────────────────────────────────────────────────┘
                        ▼
              PostgreSQL / SQLite: checks, evidence_records, rule_rows (versioned),
              rule_versions, agencies, appeals, complaints, users, roles,
              permissions, sessions, otp_challenges, audit_log (append-only),
              model_calls, settings, revoked_credentials, jobs  (Alembic migrations)
```

In Docker the check itself runs in the **worker** service (`python -m app.worker`): the API inserts a row in
`jobs`; the worker claims it (`SELECT … FOR UPDATE SKIP LOCKED`), runs the steps above and writes each step's
status to the check as it goes. The worker talks to the **llm** service (llama.cpp server) over HTTP.

```
 api ──jobs──► worker ── app/ml interfaces ──┬─ doc_ocr   Tesseract ben+eng (+ pypdfium2 for scanned PDFs)
  ▲                                          ├─ image_ocr gpu: Qwen3.5-9B vision (llm) · cpu: EasyOCR · mock
  │ heartbeat (loaded models → /health)      ├─ extract   llama.cpp json_schema → Pydantic → 1 retry → grounding
  └──────────────────────────────────────────├─ embed     gpu: Qwen3-Embedding-0.6B · cpu: multilingual-e5-small
                                             ├─ classify  TF-IDF char 2–5 + logistic regression (gated by precision)
                                             ├─ stt       faster-whisper (Bangla Whisper medium → CTranslate2), on demand
                                             └─ tts       indic-parler-tts in its own venv (subprocess), on demand + cache
```

## Model layer (`api/app/ml/`)

- **One interface per task** (`base.py`): `DocumentOCR`, `ImageOCR`, `FieldExtractor`, `SpeechToText`,
  `TextToSpeech`, `Embedder`, `WordingClassifier`. The rest of the code only calls `registry.<task>()`; a test fails
  if any module outside `app/ml` imports a model library.
- **Three implementations each**, picked by `MODEL_PROFILE=gpu|cpu|mock` (`registry.py`). Heavy libraries are
  imported lazily, so the app starts in every profile even with no model files (tested); a missing model shows as
  `available: false` with the reason in `/health`.
- **Logging:** every call logs and stores `model`, `profile`, `latency_ms` and `outcome` (`model_calls` table and
  the evidence record).
- **Catalogue** (`catalog.py`): Hugging Face repo, files and folder of every model; used by the adapters, `/health`
  and `scripts/download_models.py`.

### Memory budget

| Profile | Always loaded | On demand (one at a time, unloaded after) |
|---|---|---|
| gpu (12 GB VRAM budget) | Qwen3.5-9B Q4_K_M + mmproj F16 in llama.cpp, 8k context (~7 GB); Qwen3-Embedding-0.6B fp16 (~1.5 GB) | Whisper medium fp16 (~2 GB) or indic-parler-tts fp16 (~2.5 GB) |
| cpu (16 GB RAM budget) | Qwen3.5-4B Q4_K_M, 8k context (~3.5 GB); EasyOCR (~1 GB); multilingual-e5-small (~0.5 GB) | Whisper medium int8 (~1 GB) |

The worker runs one job at a time and STT/TTS share a lock, so the two on-demand models are never resident
together. Figures are estimates from file sizes; the measured numbers are in [EVALUATION.md](EVALUATION.md).

### Why TTS runs in its own virtualenv
`parler-tts` 0.2.3 pins `transformers==4.46.1`; Qwen3-Embedding needs a newer `transformers`. The gpu worker image
has `/opt/tts` (system packages + its own transformers) and runs `app/ml/parler_worker.py` there as a subprocess,
once per batch of missing sentences. Spoken audio is built only from fixed sentences, so the cache
(`make tts-cache`) covers everything the app says; the cpu profile serves that cache and never synthesises.

## Components

| Part | Where | Notes |
|---|---|---|
| Web app | `web/` | Next.js 16 App Router, TypeScript, Tailwind v4, shadcn/ui. Language in the URL (`/bn`, `/en`). PWA with a hand-written service worker. |
| API | `api/app/` | FastAPI. With `JP_WORKER_MODE=external` (Docker) it only queues jobs; `inline` (dev, tests) runs them in a small thread pool, `JP_SYNC_CHECKS=1` synchronously. |
| Worker | `api/app/worker.py`, `jobs.py` | Claims jobs, preloads the resident models, writes a heartbeat with model status. Jobs left running by a dead worker are re-queued once. |
| Model layer | `api/app/ml/` | Interfaces, gpu/cpu/mock implementations, catalogue, llama.cpp client. |
| Migrations | `api/migrations/` | Alembic; `0001` baseline (incl. audit triggers), `0002` jobs, embeddings, model-call profile. Run on start-up (advisory lock on PostgreSQL). |
| Rules engine | `api/app/pipeline/` | `extract.py` (fields), `tools.py` (L, C, R, T), `verdict.py` (V), `messages.py` (all reasons), `runner.py` (orchestration + evidence record). |
| Privacy | `api/app/privacy.py` | Redaction of ID, passport and phone numbers before storage and before any model call. Phone numbers become keyed hashes (for linking ads) plus the last two digits. |
| Access | `api/app/security.py`, `rbac.py`, `audit.py` | scrypt passwords, hashed session tokens, optional email codes, default-deny permission matrix, append-only hash-chained audit log. |
| Data | `data/` | Versioned seed files: one folder per country, plus the rule tables. Loaded into `rule_rows` on first start. |
| Evaluation | `api/eval/`, `data/eval/` | Items, images and truth in `data/eval`; `make eval` writes `docs/EVALUATION.md`. |

## Model choices

| Job | Choice | Why |
|---|---|---|
| OCR, documents | Tesseract 5 with `ben` + `eng` (both profiles) | Open source, CPU, has a Bangla model. |
| OCR, ad images | gpu: Qwen3.5-9B vision through llama.cpp; cpu: EasyOCR bn+en | Stylised posters and screenshots defeat Tesseract. PaddleOCR-VL-1.5 is a documented option, not implemented (Blackwell support unverified). |
| Field extraction | Regex first (phones, RL numbers, money, Bangla digits → Latin), then gpu: Qwen3.5-9B / cpu: Qwen3.5-4B (Q4_K_M GGUF, llama.cpp) with a JSON schema | The model only fills fields the regex missed, with values that literally appear in the text. |
| Speech to text | Bangla Whisper medium (`OmiKhan/bangla-asr-whisper-medium`) converted to CTranslate2, faster-whisper fp16 / int8 | Coach answers spoken in Bangla. |
| Embeddings | gpu: Qwen3-Embedding-0.6B; cpu: multilingual-e5-small | Near-duplicate ad text for the network view (with SimHash and char 5-grams). |
| Decisions | Plain code + versioned rule tables | Rule 2: code decides. |
| Explanations | Fixed bilingual templates | Explanations can only contain evidence-record facts. |
| Text to speech | Server: ai4bharat/indic-parler-tts (gpu) with a sentence cache (`GET /v1/checks/{id}/audio`); the web app still uses the phone's voice (Web Speech API) | Fixed sentences only, so every clip can be cached; audio is all-or-nothing so no warning is left out. Parler is trained on Indian Bengali: the accent for Bangladeshi listeners is [VERIFY with users]. |
| Credential | W3C VC Data Model 2.0, secured as SD-JWT with ES256 | Selective disclosure; signature checked in the browser with Web Crypto. |
| Ad linking | Keyed hash of phone numbers; agency (licence match or name as written); near-duplicate text by SimHash, embedding cosine or char 5-gram Jaccard | Links ads without storing phone numbers. |

## Failure paths

| Failure | Behaviour |
|---|---|
| Blurry or unreadable photo | "Could not verify" with the reason and what to do |
| OCR not installed | "Could not verify: reading text from photos isn't switched on"; the paste-text option still works |
| LLM down or invalid output | Retried once, then the field stays unknown. Patterns already ran. |
| A model or its files missing | The task reports `available: false` in `/health`; reads fall back to "Could not verify" (never a guess) |
| Worker down | Checks stay `queued` (they survive restarts); `/health` shows the worker heartbeat as not alive |
| A TTS clip missing (cpu) | `GET …/audio` returns 409 with a clear Bangla/English message; no partial audio |
| Background job crashes | Check marked `failed`; the image is deleted anyway; the worker sees "try again" |
| API unreachable | The web app shows the offline or error state with retry; finished results are cached on the phone |
| Rate limit hit | HTTP 429 with `Retry-After`; the worker sees "too many tries" |

## What is mocked or demo

See [REAL_VS_MOCK.md](REAL_VS_MOCK.md).
