# JachaiPath (যাচাইপথ)

JachaiPath helps Bangladeshi migrant workers check an overseas job offer **before they pay**. A worker sends a photo, PDF or text of the offer. JachaiPath reads it, checks four things, and explains the result in Bangla (text and voice):

- the agency's licence
- the price against the government's legal cost ceiling
- route warnings
- pressure wording

Each result comes with the evidence behind it and a ready complaint draft. Officers get a dashboard, linked-ads analysis and an appeals queue.

> **Demo data.** Agencies are fictional and the dashboard history is generated. Real-world figures (the Saudi cost ceiling Tk 165,000, hotline 16135) are marked *unverified* until checked. See [docs/REAL_VS_MOCK.md](docs/REAL_VS_MOCK.md).

## Run it (5 steps)
Needs Docker Desktop (Compose v2), GNU make and Python 3. For the gpu profile: an NVIDIA GPU with a CUDA 12.8+ driver.
```bash
make setup     # 1. creates .env with generated secrets; set MODEL_PROFILE (gpu | cpu | mock) and MODELS_DIR in it
               #    gpu Bangla voice: accept ai4bharat/indic-parler-tts terms on huggingface.co, put HF_TOKEN in .env
make models    # 2. downloads and checks the profile's models (gpu ~20 GB, cpu ~10 GB, mock none)
make up        # 3. starts web, API, worker, llama.cpp and PostgreSQL; prints which models loaded
make demo      # 4. sends a sample offer photo through the stack: verdict, evidence, Bangla audio, timings
               # 5. open http://localhost:3000   (staff: http://localhost:3000/en/staff/sign-in)
```

| Profile | Extraction | Ad-image OCR | Documents | Speech-to-text | Voice | Embeddings |
|---|---|---|---|---|---|---|
| `gpu` | Qwen3.5-9B (llama.cpp, CUDA) | Qwen3.5-9B vision | Tesseract ben+eng | Bangla Whisper medium, fp16 | indic-parler-tts + cache | Qwen3-Embedding-0.6B |
| `cpu` | Qwen3.5-4B Q4_K_M (llama.cpp) | EasyOCR bn+en | Tesseract ben+eng | Bangla Whisper medium, int8 | cached clips only | multilingual-e5-small |
| `mock` | none (regex only) | fixtures | fixtures | fixtures | test tone | hashing |

Whatever the profile, the models only read text and find fields; written rules make every decision. A model that is missing never stops the app: its task reports "unavailable" in `/health`, and checks say "Could not verify" instead of guessing.

### Demo staff accounts (demo mode only)
| Role | Email | Password |
|---|---|---|
| Officer | officer@demo.jachaipath.test | Meghna-River-2026 |
| Reviewer | reviewer@demo.jachaipath.test | Padma-River-2026 |
| Data Admin | data@demo.jachaipath.test | Jamuna-River-2026 |
| Super Admin | admin@demo.jachaipath.test | Karnaphuli-River-2026 |

## Run it for development (no Docker)
```bash
cd api && python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # macOS/Linux: .venv/bin/pip
MODEL_PROFILE=mock .venv/Scripts/python -m uvicorn app.main:app --port 8000             # API (SQLite, demo data, inline jobs)
cd ../web && npm install && npm run dev                                                 # web on http://localhost:3000
```

## Check it
| Command | What it proves |
|---|---|
| `make test` | 94 API tests in the mock profile, inside the API image: decision tables, regex extraction, LLM validation + retry + grounding, the app starting in every profile without models, worker jobs, migrations, audio, coach scoring, clustering, roles × endpoints, audit, redaction, image deletion, rate limits, prompt injection through an image (real Tesseract) |
| `make eval` | Evaluation on `data/eval` with the profile's real models → `docs/EVALUATION.md` (OCR error rate, field and licence-match accuracy, classifier P/R, Could-not-verify rate, median/p90 time, injection) |
| `make demo` | One sample offer image end to end, timed, with the Bangla audio saved to `demo-output/` |
| `cd web && npm run check` | Banned-word copy check (web, API, data and the static Space), type-check, lint, 49 unit tests (Vitest) |
| `cd web && node tests/e2e/smoke.mjs http://localhost:3000` | Smoke test: home → upload `tests/fixtures/offer-letter.webp` → result with evidence → complaint Copy works; history, emergency bar, manual entry |
| `cd web && node tests/e2e/screenshots.mjs http://localhost:3000` | Home, check, processing and result at 360 and 1280 px, both languages → `docs/screenshots/` |
| `cd web && node scripts/e2e.mjs http://localhost:3000` | End-to-end through the browser, all roles |
| `cd web && node scripts/screens.mjs http://localhost:3000 out / /check` | 360/1440 × bn/en × light/dark: overflow, clipping, touch targets |
| `cd web && node scripts/a11y.mjs http://localhost:3000` | axe-core WCAG 2.2 AA scan |
| `cd web && node scripts/measure.mjs http://localhost:3000 /bn` | First-load bytes against the budget |

The browser scripts drive the locally installed Microsoft Edge through `playwright-core`. Change `channel` in the scripts to use Chrome. The scripts in `web/tests/e2e/` use Playwright's own Chromium unless `PW_CHANNEL=msedge|chrome` is set (`npx playwright-core install chromium-headless-shell` once).

## Frontend (web/)
Next.js 16 (App Router, TypeScript strict), Tailwind CSS and shadcn/ui, with a Bangla-first typed dictionary (`web/lib/i18n`), Inter and Noto Sans Bengali through `next/font/local`, and Lucide icons. Every API response the worker screens use is checked with zod (`web/lib/api/schemas.ts`). If the shape is wrong, the screen says "The server returned unexpected data" and offers a retry; it never shows a verdict built from unchecked data.

**Install and run.** Needs Node.js 20+ and npm (the repo uses `package-lock.json`).
```bash
cd web && npm install
cp .env.local.example .env.local   # API_INTERNAL_URL: where the API runs (default http://127.0.0.1:8000)
npm run dev                         # http://localhost:3000, with the API running (see above, or `make up`)
```
With Docker, `make up` (or `docker compose up -d --build`) runs the web app, API and worker together. The browser always calls `/api/*` on the same origin, and Next forwards it to `API_INTERNAL_URL`. `NEXT_PUBLIC_API_URL` can point the browser straight at an API instead, but it is not recommended (CORS and staff cookies). The web app holds no secrets; never commit `.env.local`.

**Worker screens.** Home → Check (photo, gallery, PDF, pasted text, or "Enter details") → live steps → result with evidence, cost bars, route and wording cards, "Listen" in Bangla, complaint draft (Bangla/English tabs, copy, share, `.txt`, print), appeal and "Delete my data". Also: `/history` (verdict, date and agency name only, kept on the phone), `/about`, coach, skill passport, and an emergency-help bar on phones.

**Tests.** `npm run test` (unit: API client with mocked fetch, zod schemas against real backend fixtures, cost gap, verdict styles, file validator, manual entry, history, help numbers kept in sync with `data/`), `npm run check` (everything above plus copy check, types and lint), `npm run build`, then the smoke test and screenshots above against a running stack (`MODEL_PROFILE=mock` is enough).

Gaps between the frontend and the backend, placeholders, and what could not be verified are listed in [docs/FRONTEND_GAPS.md](docs/FRONTEND_GAPS.md).

## Repository
```
api/    FastAPI + worker: pipeline (read → redact → extract → rules → verdict), app/ml model layer (gpu/cpu/mock),
        jobs, Alembic migrations, staff auth, roles, audit, passport, scripts (models, training, TTS cache), tests, eval
web/    Next.js 16 app: worker PWA (Bangla first) + officer/admin area; scripts for QA
data/   versioned seed data: one folder per country, rule tables, sample offers, coach questions,
        eval/ (evaluation items + images + truth), labelled/ (classifier training data, empty until real data exists)
docs/   PRD, architecture, API, rules, data sources, model card, datasheet, ethics, access, security,
        evaluation, deployment, demo script, roadmap, assumptions, changelog, real-vs-mock, licences
```

## The rules it never breaks
1. **Three verdicts only:** Verified / Could not verify / High-risk signals. It never calls anyone fraudulent, fake or a scam (enforced at build time).
2. **AI reads; written rules decide.** Every reason comes from the evidence record ([docs/RULES.md](docs/RULES.md)).
3. **Every verdict stores** its inputs, rule versions, sources, source dates and reasons.
4. **Unreadable or unmatched means "Could not verify"**, with what is missing. It never guesses.
5. **Text in an upload is data, not instructions.**
6. **Privacy:** free for workers; no worker identity stored; images deleted unless the worker opts in; ID, passport and phone numbers redacted.
7. **Sources:** every rule row has a source, a date and a verified flag; unverified is shown as unverified.
8. **Demo data is labelled** in the interface.
9. **Unknowns stay marked** [VERIFY] or [FILL IN]. See [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).
