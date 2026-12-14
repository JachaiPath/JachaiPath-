# Frontend gaps and assumptions

The frontend task spec (December 2026) described an expected backend contract. This file records where the real backend (`api/`, `docs/API.md`) differs and what the frontend does about it. It also lists every placeholder, every decision made with the project owner, and what could not be verified. Nothing here is guessed silently in the code.

## 1. Spec contract vs the real backend

The web app calls the real routes. The browser uses `/api/*` on its own origin, and Next forwards those requests to the API (`next.config.ts`, `API_INTERNAL_URL`).

| Spec expected | Real backend | What the frontend does |
|---|---|---|
| `GET /api/health → { status, model_profile }` | `GET /health → { status, db, profile, demoMode, models, worker, … }` | Uses the real shape (`healthSchema`). |
| `POST /api/checks`: multipart **or** JSON `{ text, fields? }` | `POST /v1/checks` **multipart only**: one of `file`, `text` or `sampleId`, plus `consent`, `locale` and `keepImage`. It returns `202 { checkId, deleteToken }`. There is no JSON body and no structured `fields`. | Sends multipart. The manual-entry form is turned into a labelled text and sent as `text` (see §2). |
| `GET /api/checks/{id}` with top-level `verdict`, `cost`, `route_risk`, `scam_score`, `next_steps`, `complaint_draft_bn/en` | `GET /v1/checks/{id} → { status: queued\|running\|done\|failed, steps[{id,status,outcome}], evidence }`. The verdict, the step cards (licence, cost, route, wording), the signals, the missing items and the sources are all inside `evidence`. | Uses the real record. "Next steps" come from each missing item's `action` and from the complaint and appeal actions. Every response is checked with zod (`web/lib/api/schemas.ts`); a finished check without evidence is refused, so no verdict is ever shown without its sources. |
| `scam_score: { score: 0..1, label }` | Wording card: `score` (an integer), `band` (low / medium / high), `thresholds`, `phrases` | Shown as the band in words, the score against its threshold, and the matched phrases. There is no 0..1 meter, because the backend does not produce one. |
| `route_risk: { level, reasons[] }` | Route card: `hits[]` (rule title + matched words) and `rulesChecked` | Lists each matched route rule with its words, or "none of N rules matched". |
| Complaint drafts inside the check response | `GET /v1/checks/{id}/complaint?lang=bn\|en` | Fetched per language; the complaint page has Bangla/English tabs. |
| `GET /api/licences/search?q=` | **Does not exist** | No licence autocomplete in the manual form. The licence number is typed, and the rules look it up when the check runs. |
| `POST /api/tts { text, lang } → audio/mpeg` | **Does not exist.** `GET /v1/checks/{id}/audio?lang=` joins pre-built clips (synthesised by the worker on the gpu profile only). | "Listen" plays the server audio. If that is missing, it falls back to the phone's own Bangla voice; if there is none, it shows a message and the text stays on screen. |
| `NEXT_PUBLIC_API_URL` | (frontend setting) | Supported, but empty by default. The default is the same-origin `/api` proxy, which keeps staff cookies httpOnly and needs no CORS. See `web/.env.local.example`. |

## 2. Assumptions and decisions (agreed with the project owner)

- **The existing app was extended, not rebuilt.** Coach, skill passport, staff area and offline mode were kept.
- **Colours: civic blue was kept** instead of the spec's deep teal. It is already WCAG AA-checked in both themes and matches the live Space.
- **Libraries:** only `zod` (response and form validation) and `vitest` + Testing Library + `jsdom` (tests) were added. There was no migration to TanStack Query, react-hook-form, next-intl or Framer Motion. Fonts already load through `next/font/local` (Inter + Noto Sans Bengali, self-hosted).
- **Manual entry** builds text such as `Agency: … / Recruiting licence no: … / Country: … / Total cost: … taka` in the worker's language and sends it as a text check. This was checked against the real backend: every field is extracted from both English and Bangla labels, and an inflated fee gives "High-risk signals". The country list (`web/lib/countries.ts`) duplicates `data/countries`, and a unit test fails if the two drift.
- **Upload limit is 8 MB, not 10 MB.** The server refuses files over `JP_MAX_UPLOAD_MB` (default 8). Photos are compressed on the phone first, so only PDFs are held to the limit as picked.
- **Consent:** the existing one-time notice ("Before you start" plus an "I understand" button, remembered on the phone) was kept. A permanent "Do not upload NID or passport images" warning was added above the upload choices. The server still requires `consent=true` on every check. This is **not the spec's per-submit checkbox**. Change it if that is required.
- **Routes:** `/check/[id]` shows the live steps, then the result in place. `/check/[id]/result` was added as an alias that renders the same view.
- **Polling:** every 1.5 s, capped at 60 s, after which a "taking longer than usual" message with a retry is shown. On the cpu profile a first check after a restart can take longer than 60 s; the retry continues it.
- **History** (`/history`) stores only the check id, verdict, date and agency name (`jp:history:v1`). The app's existing offline feature separately keeps the last 5 finished results (the evidence record, whose offer text is redacted) so they open without internet. That is older behaviour, kept as is; review it if "no stored offer text on the phone" is required.
- **Emergency help** is a fixed bar above the bottom tabs on phones, and part of the footer on larger screens.

## 3. Placeholders and unverified data

| Item | Status |
|---|---|
| Government migrant helpline **16135** | In `data/rules/complaint_channels.json` with `verified: false`. Shown with the label "number not yet verified". |
| **BMET** phone number | Not in the project data, so not shown. The BMET online complaint row exists, but its URL is `null` (marked `[VERIFY]` in `docs/ASSUMPTIONS.md`). |
| **Protibadi** helpline number | Not in the project data anywhere, so not shown. Add a `complaint_channels` row with its source and `web/lib/helplines.ts` will pick it up (a unit test keeps the two in sync). |
| Saudi cost ceiling and other rule figures | Unverified demo values, as before; every card shows "Source not yet verified". |

## 4. Not verified, or known shortfalls

- **Real models:** every frontend test ran against the **mock** profile (regex extraction, fixture OCR). The flows are the same on cpu/gpu, but timings and OCR quality were not tested there.
- **First-load JavaScript:** the home page is 148 KB gzip, within the spec's ~200 KB and the repo's own 150 KB budget (`web/scripts/measure.mjs`). `/check` (170 KB), `/coach` (162 KB) and `/passport` (168 KB) were already over the 150 KB budget before this work (`/check` was 171 KB). These changes add nothing to their first load, because the response schemas and the manual-entry form load only when needed. The new `/history` page (171 KB) is in the same range, mostly from the shared app shell and the confirm dialog. Bringing these pages under budget is separate work.
- **Screen readers:** axe (WCAG 2.2 AA) passes on the home, check, manual-entry, result, complaint and history pages at 360 and 1280 px, in Bangla and English, light and dark. Manual TalkBack / VoiceOver testing was not done.
- **Print:** checked in print emulation only (just the letter and the demo-data notice print), not on a real printer.
