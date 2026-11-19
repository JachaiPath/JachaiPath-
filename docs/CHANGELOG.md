# Changelog

## 0.1.0 (2026-11-16): first runnable release candidate

### Added
- **Web app (Next.js 16, Bangla first):**
  - design tokens (light and dark), worker shell, PWA with offline pages
  - check flow: consent, upload or paste, live steps, verdict with evidence, read-aloud, complaint draft, appeal, delete my data, saved results
  - coach (one trade)
  - skill passport with QR and browser verification
  - About and safeguards page
  - staff area: sign-in with optional email code and password reset; dashboard, flagged agencies with drawers, linked-ads graph and list, appeals; rule tables, users, audit log, permissions, settings
- **API (FastAPI):**
  - check pipeline (read, redact, extract, licence, cost, route, wording, verdict) with the full evidence record and live step status
  - roles and default-deny permissions, sessions, audit hash chain, rate limits, retention sweep
  - versioned rule tables; SD-JWT credential issuer
- **Data:** country config folders; rule tables with source and verified flags; fictional demo agencies; four sample offers (images plus stored text); demo coach questions.
- **Quality:**
  - 36 API tests
  - end-to-end browser test (30+ checks)
  - visual QA matrix (360/1440 × bn/en × light/dark)
  - axe-core accessibility scan
  - bundle measurement, evaluation harness (including real OCR in Docker) and licence report
- **Deployment:** Dockerfiles, docker-compose with PostgreSQL, `.env.example`, deployment, backup and rollback guide.

### Changed during hardening
- **Shell:** navigation reads the URL inside Suspense, so dynamic routes prerender cleanly.
- **Worker pages:** use native dialog, toast, checkbox and radio controls (−15 to −24 KB of JS); Radix Label and Switch replaced by native versions.
- **Licence numbers:** extraction accepts OCR-confused digits (`RL-DO142`) at lower confidence (found with real OCR in Docker).
- **Staff forms:** use `method="post"`, so a submit before hydration never puts passwords in a URL.
- **API image:** compiles Python bytecode with the runtime interpreter (pip-written `.pyc` files were corrupt on Docker Desktop).
