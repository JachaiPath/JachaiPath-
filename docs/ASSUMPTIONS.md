# Assumptions and open items

## Facts to verify before any public use ([VERIFY])
| Item | Where it lives | How to close it |
|---|---|---|
| Saudi Arabia maximum migration cost Tk 165,000 | `data/countries/SA/country.json` → `cost_ceilings` | Check the original government circular; then set `verified: true` with its URL and date (Admin, Rule tables) |
| Ceilings for MY, QA, AE, OM, KW | not entered ([FILL IN]) | Enter from circulars |
| Exchange rates (approximate) | `exchange_rates` | Replace with Bangladesh Bank rates; decide on an update rule |
| Overseas Employment Platform agent list: URL and scraping terms | `docs/DATA_SOURCES.md` | Confirm terms; ingest as unverified, spot-check, verify |
| BAIRA directory | same | same |
| Route rules (visit visa, visa after arrival, sea/transit) | `route_rules` | Link the official embassy or ministry advisories |
| Hotline 16135 (name, hours) and the BMET online complaint URL | `complaint_channels` | Confirm with the ministry |
| Licence-number format (`RL-…`) | `extract.py` | Confirm from the real list and adjust the pattern |
| 010 phone prefix unused by operators (used in sample images) | `lib/samples.ts` | Confirm with BTRC numbering, or switch to fully masked numbers |
| Coach topics match the Saudi skill test for electricians | `data/coach/electrician.json` | Align with the official test blueprint |
| Data-location requirements under Bangladesh law | `docs/DEPLOYMENT.md` | Legal advice |

## Open items ([FILL IN])
- Team members and roles
- NRB collaborator
- Repository URL and hosting choice
- Pilot partners or letters of interest (or "none yet")
- Labelled ad set (300+) and annotator agreement
- Event date (for the roadmap)
- Real credential issuer identity (DID) and key custody

## Design assumptions (decided during the build)
- **"Verified" needs verified sources.** An unverified source can raise a warning but never supports "Verified", so the demo shows no "Verified" result until the Saudi ceiling is verified.
- **Phone numbers:** stored only as keyed hashes plus the last 2 digits, to link ads without storing numbers.
- **District view:** shows agency office districts, never worker locations. A real district map was dropped in favour of ranked bars plus a table, to avoid a large geodata download.
- **Language:** Bangla is the default, with the language in the URL; amounts and dates use Bangla digits; identifiers are shown as printed.
- **Touch targets:** 48px minimum on touch screens; 40px buttons only with a mouse in dense staff tables.
- **Speech:** read-aloud uses the phone's own Bangla voice; there is no server TTS yet.
- **Workers:** no accounts. The random check id in the link is the only way back to a result.
- **Bundle budget:** 150 KB of gzipped JS was set for worker pages. Home and About meet it; the interactive pages are 162–172 KB (see `SECURITY.md`).
