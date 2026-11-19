# JachaiPath: web app

The Next.js 16 frontend: the worker PWA (Bangla first) and the officer/admin area. See the root [README](../README.md) to run the whole stack.

```bash
npm install
npm run dev        # http://localhost:3000. Needs the API on http://127.0.0.1:8000 (API_INTERNAL_URL to change)
npm run build && npm start
```

## How it talks to the API
- **Single entry point:** components only use `api` from `@/lib/api` (`lib/api/client.ts` is the interface, `http.ts` the implementation, and `types.ts` mirrors the FastAPI responses).
- **Same origin:** the browser calls `/api/...`; `next.config.ts` rewrites that to `API_INTERNAL_URL`. Staff session cookies stay httpOnly and same-origin.
- **Demo label:** `NEXT_PUBLIC_DEMO_MODE=false` hides the "demo data" strip. Set it at build time.

## Structure
```
app/[lang]/(worker)/   home, check (upload → live steps → verdict → complaint / appeal), coach, passport, verify, about, design
app/[lang]/(staff)/    officer (dashboard, agencies, network, appeals) and admin (rules, users, audit, permissions, settings)
app/[lang]/staff/      sign-in, password reset
components/            ui (shadcn + lite native controls), shell, check, coach, passport, staff, verdict, evidence, data-state
lib/i18n/              common dictionary + per-area sections (bn is the source; en must match its shape)
lib/                   api client, formatting (Bangla digits, lakh grouping), image compression, SD-JWT verify, device storage
proxy.ts               language redirect + route-level staff guard
public/sw.js           offline service worker
scripts/               check-copy, e2e, screens, a11y, measure, slow-network, make-assets
```

## Quality scripts
`npm run check`, then `scripts/e2e.mjs`, `screens.mjs`, `a11y.mjs` and `measure.mjs` (see the root README). They drive the installed Microsoft Edge through `playwright-core`.
