# Backend gap report

Audit date: 2026-11-19. Baseline commit `4eacfd1`.

## Audit facts
- **Tests:** API tests pass 36/36 (`python -m pytest`). Web `npm run check` passes.
- **App:** the current Docker stack (web, api, db) starts and reports healthy; `/health` shows Tesseract 5.5.0 with Bangla.
- **Machine:**
  - Windows 11, RTX 5070 Ti 16 GB (Blackwell, needs CUDA ≥ 12.8 builds)
  - 32 GB RAM
  - C: has 36 GB free (Docker's disk lives there); D: has 287 GB free
- **GPU in Docker:** `docker run --gpus all … nvidia-smi` works.
- **`make`:** not installed on this machine.
- **Git:** the root folder was not a git repository. `web/.git` held only the create-next-app scaffold commit; it was moved to `D:\jachaipath-backups\web-scaffold.git`, and a root repository was created.
- **Models:** every model ID in the brief exists on Hugging Face (checked through the HF API):
  - `Qwen/Qwen3.5-9B`, `Qwen/Qwen3.5-4B`, `google/gemma-4-E4B-it`, `PaddlePaddle/PaddleOCR-VL-1.5`, `OmiKhan/bangla-asr-whisper-medium`, `Qwen/Qwen3-Embedding-0.6B`, `intfloat/multilingual-e5-small`
  - `ai4bharat/indic-parler-tts` (gated: needs an HF token and accepting its terms)
- **No official Qwen GGUF:** Qwen publishes no GGUF of Qwen3.5-9B/4B, so the plan uses the `unsloth/Qwen3.5-9B-GGUF` and `unsloth/Qwen3.5-4B-GGUF` quantisations (Q4_K_M + mmproj F16). These are the same models, quantised, not substitutes.
- **Dependency conflict:** `parler-tts` 0.2.3 pins `transformers==4.46.1`, while Qwen3-Embedding needs a newer `transformers`. TTS therefore runs in its own virtualenv inside the worker image.

## Gaps

| # | Component | Status | Evidence | Fix plan | Priority |
|---|---|---|---|---|---|
| 1 | Model adapter layer (one interface per task, `MODEL_PROFILE=gpu\|cpu\|mock`) | missing | OCR called directly in `pipeline/ocr.py`; optional Ollama call in `pipeline/llm.py`; no profile setting | `app/ml/` package: interfaces + registry + gpu/cpu/mock implementations; the pipeline calls only interfaces | P0 |
| 2 | OCR, documents (Tesseract ben+eng) | partial | `ocr.py` handles images; PDFs only through their text layer (`pypdf`); scanned PDFs return "no text" | Tesseract adapter; render scanned PDF pages with `pypdfium2` | P1 |
| 3 | OCR, ad images (Qwen3.5-9B vision / EasyOCR) | missing | none | gpu: llama.cpp vision call; cpu: EasyOCR bn+en; mock: stored sample text | P0 |
| 4 | Field extraction with LLM + JSON schema + Pydantic + one retry | partial | regex extractor in `extract.py`; optional Ollama with hand-written validation; no Pydantic | Regex first (kept), then the llama.cpp server with `json_schema`, Pydantic model, retry once, grounding check, unknown on failure | P0 |
| 5 | Regex pre-pass: phones, RL numbers, money, Bangla digits to Latin | partial | `extract.py` + `privacy.py` do this, but contact phone isn't an extracted field | Add `contact_phone` (masked + keyed hash only) | P1 |
| 6 | Speech-to-text (Bangla Whisper, faster-whisper) | missing | none | Convert to CTranslate2; adapter loads on demand, unloads after use; fp16 on GPU, int8 on CPU | P1 |
| 7 | Text-to-speech + audio cache | missing | the web app uses the phone's voice only | indic-parler-tts in a separate venv (subprocess, on demand); sentence cache; verdict audio built from cached fixed sentences; the cpu profile serves the cache only, with a clear "clip missing" message | P0 |
| 8 | Embeddings | missing | template linking uses SimHash only (`fingerprint.py`) | Qwen3-Embedding-0.6B (gpu) / multilingual-e5-small (cpu) / hashing vectors (mock); store per check | P1 |
| 9 | Scam classifier (TF-IDF char 2–5 + LR) + training script | missing | wording score is rules only (`tools.py`) | `scripts/train_classifier.py` reads `data/labelled/`, saves the model + metrics; the wording step uses the classifier only if its saved held-out precision clears a floor | P1 |
| 10 | Model-call logging (name, profile, latency, outcome) | partial | `model_calls` table has no profile column | Add the profile; log every adapter call | P1 |
| 11 | API: audio endpoint | missing | none | `GET /v1/checks/{id}/audio`, `GET /v1/audio/{key}` | P0 |
| 12 | API: coach answer scoring | missing | scoring happens only in the browser | `POST /v1/coach/trades/{id}/questions/{qid}/answer` (choice or audio → STT → match) | P1 |
| 13 | API: health shows loaded models | partial | `/health` shows OCR and LLM only | Per-task implementation, loaded/not loaded, profile, model id | P1 |
| 14 | Pipeline: background job per check with step status | partial | thread pool inside the API process (`runner.py`); a job is lost if the API restarts | `jobs` table + separate `worker` service (Postgres `SKIP LOCKED`); in-process mode kept for tests and dev | P0 |
| 15 | Rules: licence lookup exact then fuzzy, with match score | partial | exact licence number + fuzzy *name*; no fuzzy licence number | Add a fuzzy licence-number match (edit distance 1, with OCR-confusion map) at lower confidence (never high-risk on its own) | P2 |
| 16 | Rules: cost (multiple, months of wages), route, verdict decision table | done | `tools.py`, `verdict.py`, tests | keep | – |
| 17 | Database migrations | missing | `Base.metadata.create_all` at start-up | Alembic with an initial migration (incl. audit triggers) + new tables; run on start | P0 |
| 18 | Seeds with source_url / source_date / verified; demo labels | done | `data/rules/*.json`, `seed.py`, UI labels | keep; add `make seed` | – |
| 19 | Scam-network clustering (phone, near-duplicate text by embeddings + char n-grams, agency name) | partial | `/v1/staff/network` links phone hash + SimHash only | Union-find over phone hash, agency, embedding cosine and char-n-gram Jaccard; thresholds in config | P1 |
| 20 | Security: roles, rate limits, append-only audit, env secrets | done | `rbac.py`, `ratelimit.py`, `audit.py`, tests | keep; new endpoints get the same checks | – |
| 21 | TTS cache builder (fixed sentences + coach questions) | missing | none | `scripts/build_tts_cache.py` | P1 |
| 22 | Docker: llama.cpp server, worker, GPU override, CPU default | missing | compose has web/api/db only | `llm` + `worker` services; `docker-compose.gpu.yml`; models bind-mounted from `MODELS_DIR` (on D:) | P0 |
| 23 | Makefile (setup, models, up, test, eval, seed, demo) | missing | none; `make` not installed on this machine | Add a Makefile; on Windows it needs GNU make (decision below) | P0 |
| 24 | `.env.example` with every variable explained | partial | exists, some variables only | Rewrite | P1 |
| 25 | `scripts/download_models.py` (per profile, Whisper to CT2, file checks) | missing | none | Write it; runs inside the worker image | P0 |
| 26 | Tests: rules, redaction, regex, verdict table | done | `tests/test_pipeline.py`, `test_privacy.py` | add regex-extraction unit tests | P2 |
| 27 | Integration test of the full pipeline in mock profile | partial | tests run the pipeline without a profile concept | Run the tests under `MODEL_PROFILE=mock` | P1 |
| 28 | Evaluation on `/data/eval` (OCR error rate, field accuracy, licence match, classifier P/R, CNV rate, median/p90) | partial | `api/eval/run_eval.py` uses `api/eval/golden.json`; no CER, no classifier metrics, no p90; `/data/eval` missing | Move to `data/eval/` (images + truth JSON), add metrics, `make eval` | P1 |
| 29 | Prompt-injection test through an *image* | partial | text-only test exists | Generate an image with injection text; run it through OCR | P1 |
| 30 | README in ≤ 5 steps for the new setup | partial | README covers the old stack | Update | P2 |
| 31 | PaddleOCR-VL-1.5 (optional OCR) | not planned now | needs PaddlePaddle with Blackwell (sm_120) support; unverified | Leave as a documented option; not implemented unless asked | P3 |

## Decisions only you can make
1. **Hugging Face token** for the gated `ai4bharat/indic-parler-tts`: accept its terms on the model page and give a read token (as `HF_TOKEN` in `.env`). Without it, Bangla TTS can't be downloaded; everything else still works.
2. **`make` on Windows:** install GNU make (`winget install ezwinports.make`), or run the same targets from WSL/Git Bash scripts.
3. **Docker disk on C: (36 GB free):** the GPU worker image (PyTorch CUDA) and the llama.cpp CUDA image together need roughly 12–15 GB. This fits, but leaves little room. Docker Desktop can move its disk to D: (Settings, Resources, Advanced, Disk image location).
4. **CPU-profile extractor:** the brief allows Gemma 4 E4B-it or Qwen3.5-4B. I plan **Qwen3.5-4B Q4_K_M** (2.7 GB vs 5.0 GB). Say if you prefer Gemma.

## Status after fixes (2026-11-19)

| # | Status | Where / note |
|---|---|---|
| 1 | done | `api/app/ml/` (interfaces, registry, catalog); a test fails if code outside it imports a model library |
| 2 | done | Tesseract adapter + pypdfium2 for scanned PDFs |
| 3 | partial | gpu: Qwen3.5-9B vision (tested end to end: docs/EVALUATION.md). cpu: EasyOCR adapter in place, but **not yet measured**: docs/EVALUATION_CPU.md ran without any image reader and is not a cpu-profile result (see the note at its top) |
| 4 | done | llama.cpp json_schema + Pydantic + 1 retry + grounding; Qwen3.5-9B tested (~1.4 s) |
| 5 | done | `contact_phone` (masked tail + keyed hash) |
| 6 | done | CTranslate2 fp16 on the GPU; 17.7% WER on 200 FLEURS bn clips (docs/EVALUATION_STT.md) |
| 7 | partial | code, cache, audio endpoints and web playback done; **Parler not downloaded: gated, `HF_TOKEN` not set** |
| 8 | done | Qwen3-Embedding-0.6B (gpu, tested), e5-small (cpu), hashing (mock) |
| 9 | partial | training script done and tested; **not trained: no real labelled data** |
| 10 | done | `model_calls.profile`, every call logged |
| 11–13 | done | audio, coach answer, `/health` with per-task model status from the worker heartbeat |
| 14 | done | `jobs` table + `worker` service |
| 15 | done | rule L3b (OCR near match → Could not verify) |
| 17 | done | Alembic 0001/0002; existing PostgreSQL upgraded in place |
| 19 | done | `pipeline/cluster.py` |
| 21 | done | `scripts/build_tts_cache.py` (needs Parler to synthesise) |
| 22–25 | done | compose llm + worker, gpu and mock overrides, Makefile, `.env.example`, `download_models.py` |
| 26–29 | done | 71 tests; `make eval` on `data/eval` (synthetic); image injection test |
| 30 | done | README in 5 steps |
| 31 | not done | PaddleOCR-VL-1.5 not attempted |

Results: [Result.md](../Result.md). Next steps: [Roadmap.md](../Roadmap.md).
