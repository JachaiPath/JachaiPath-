# JachaiPath (যাচাইপথ)

JachaiPath helps Bangladeshi migrant workers check an overseas job offer **before they pay**. A worker sends a photo, PDF or text of the offer. JachaiPath reads it, checks four things, and explains the result in Bangla (text and voice):

- the agency's licence
- the price against the government's legal cost ceiling
- route warnings
- pressure wording

Each result comes with the evidence behind it and a ready complaint draft. Officers get a dashboard, linked-ads analysis and an appeals queue.

> **Demo data.** Agencies are fictional and the dashboard history is generated. Real-world figures (the Saudi cost ceiling Tk 165,000, hotline 16135) are marked *unverified* until checked. See [docs/REAL_VS_MOCK.md](docs/REAL_VS_MOCK.md).

## Run it (Docker, 3 steps)
```bash
cp .env.example .env              # 1. set JP_SECRET_KEY and POSTGRES_PASSWORD to long random strings
docker compose up --build -d      # 2. web + API (with Bangla OCR) + PostgreSQL
# 3. open http://localhost:3000   (staff: http://localhost:3000/en/staff/sign-in)
```

### Demo staff accounts (demo mode only)
| Role | Email | Password |
|---|---|---|
| Officer | officer@demo.jachaipath.test | Meghna-River-2026 |
| Reviewer | reviewer@demo.jachaipath.test | Padma-River-2026 |
| Data Admin | data@demo.jachaipath.test | Jamuna-River-2026 |
| Super Admin | admin@demo.jachaipath.test | Karnaphuli-River-2026 |

## Run it for development (no Docker, 4 steps)
```bash
cd api && python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # macOS/Linux: .venv/bin/pip
.venv/Scripts/python -m uvicorn app.main:app --port 8000                                # API (SQLite, demo data)
cd ../web && npm install && npm run dev                                                 # web on http://localhost:3000
# images need Tesseract with Bangla (apt install tesseract-ocr tesseract-ocr-ben); text and samples work without it
```

## Check it
| Command | What it proves |
|---|---|
| `cd api && python -m pytest` | 36 tests: decision tables, samples, roles × endpoints, audit append-only and chain, redaction, image deletion, rate limits, prompt injection, credential tampering |
| `cd api && python -m eval.run_eval` | Evaluation report → `docs/EVALUATION.md` |
| `cd web && npm run check` | Banned-word copy check (web, API and data), type-check, lint |
| `cd web && node scripts/e2e.mjs http://localhost:3000` | End-to-end through the browser, all roles |
| `cd web && node scripts/screens.mjs http://localhost:3000 out / /check` | 360/1440 × bn/en × light/dark: overflow, clipping, touch targets |
| `cd web && node scripts/a11y.mjs http://localhost:3000` | axe-core WCAG 2.2 AA scan |
| `cd web && node scripts/measure.mjs http://localhost:3000 /bn` | First-load bytes against the budget |

The browser scripts drive the locally installed Microsoft Edge through `playwright-core`. Change `channel` in the scripts to use Chrome.

## Repository
```
api/    FastAPI: pipeline (read → redact → extract → rules → verdict), staff auth, roles, audit, passport, tests, eval
web/    Next.js 16 app: worker PWA (Bangla first) + officer/admin area; scripts for QA
data/   versioned seed data: one folder per country, rule tables, sample offers, coach questions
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
