# Seed data

Loaded into the database on first start (empty database only). After that, the Data Admin maintains the rule tables in the app, and every change is versioned and audited.

| Path | Contents | Status |
|---|---|---|
| `countries/<CODE>/country.json` | Names, aliases, currency, the legal cost ceiling (if known) and an exchange rate, each with source fields | SA ceiling Tk 165,000 **unverified** [VERIFY]; exchange rates approximate [VERIFY]; other ceilings [FILL IN] |
| `rules/licence_snapshot.json` | 24 **fictional** agencies (demo only; never loaded when `JP_DEMO_MODE=0`) | demo |
| `rules/route_rules.json` | Route warning patterns | team-written, unverified [VERIFY advisories] |
| `rules/text_signals.json` | Pressure-wording groups, weights, thresholds | team-written, unverified |
| `rules/complaint_channels.json` | Hotline 16135 and the BMET online module | unverified [VERIFY] |
| `samples/` | Four sample offers: stored text (`*.txt`), images and a manifest | demo, watermarked |
| `coach/electrician.json` | Ten practice questions | demo, unofficial [VERIFY] |

Every rule row has `source_name`, `source_url`, `source_date`, `verified` and `entered_by`. Add a country by adding a folder, without changing any code. See [docs/DATA_SOURCES.md](../docs/DATA_SOURCES.md).
