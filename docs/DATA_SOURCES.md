# Data sources

Every rule-table row carries `source_name`, `source_url`, `source_date`,
`verified` and `entered_by` (plus `demo` for fictional rows). Unverified rows
are shown to users as "Source not yet verified". **Nothing below has been
verified yet.**

| Source | Used for | Owner | Format / how obtained | Date in seed | Status |
|---|---|---|---|---|---|
| Overseas Employment Platform public agent list | Licence snapshot | Government [VERIFY owner name] | [VERIFY URL and scraping terms] | none | **Not loaded.** The demo uses 24 fictional agencies (`data/rules/licence_snapshot.json`, `demo: true`, licence prefix `RL-D`) |
| BAIRA member directory | Second check of agency names | BAIRA | [VERIFY URL and terms] | none | Not loaded |
| Government-fixed maximum migration cost per country | Cost ceiling | Government circular [VERIFY issuer] | Manual entry from the circular | 2026-11-01 (entry date) | Saudi Arabia Tk 165,000 entered from the project context, `verified: false` [VERIFY against the original circular]. All other countries: [FILL IN] |
| Bangladesh Bank exchange rates | Months-of-wages estimate | Bangladesh Bank | Manual entry | 2026-11-15 | **Approximate values** entered for the demo (SAR 32.5, MYR 29, QAR 33.5, AED 33.2, OMR 317, KWD 398 BDT), `verified: false` [VERIFY for the check date] |
| Embassy and ministry advisories | Route rules | Ministries / embassies [VERIFY] | Manual | none | Three team-written patterns (`RR-VISIT-VISA`, `RR-VISA-AFTER-ARRIVAL`, `RR-SEA-TRANSIT`), `verified: false`, each waiting for an advisory link [VERIFY] |
| Pressure-wording patterns | Wording score | JachaiPath team | Manual | 2026-11-12 | Seven groups with hand-set weights; to be re-weighted from the labelled ad set |
| Complaint channels | Complaint draft | Government | From the project context | 2026-11-15 | Hotline 16135 [VERIFY]; BMET online complaint module, URL [VERIFY] |
| Labelled ad set | Evaluation, weights | JachaiPath team | Collected and anonymised by the team | none | [FILL IN]: target 300+ ads. Not built yet. See [DATASHEET.md](DATASHEET.md) |
| Coach questions | Practice | JachaiPath team | Written as general electrical-safety questions | 2026-11 | Demo, unofficial [VERIFY against the official test blueprint] |

## Adding a country
1. Create `data/countries/<CODE>/country.json` with its names, aliases, currency and currency words, and the ceiling if known (with source fields and `verified: false`).
2. Restart the API on an empty database, or add the ceiling and exchange-rate rows in Admin, then Rule tables.
3. Once someone has checked the ceiling against the original circular, set `verified: true` (Admin, Rule tables, Edit). The change is versioned and audited.
