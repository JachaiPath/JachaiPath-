# Roadmap

The event date is [FILL IN], and team roles are [FILL IN]. The plan below counts weeks back from the event.

## Five-week plan to the event
| Week | Goal | Done when |
|---|---|---|
| 1 | Verify facts | Saudi ceiling checked against the original circular (flip `verified`); hotline 16135 and the BMET module confirmed; route rules linked to official advisories; agent-list URL and scraping terms confirmed |
| 2 | Real data | Real licence snapshot loaded as unverified rows, then spot-checked; demo agencies kept only in demo mode; ceilings for the next 3 destinations entered from circulars |
| 3 | Labelled ad set | 300+ anonymised ads labelled by two annotators; kappa reported; evaluation re-run with real OCR on phone photos |
| 4 | Fix what the data shows | Amounts in words ("2 lakh"), romanised Bangla, extra wording groups; re-tune the blur threshold; consider the optional LLM extractor if pattern recall is low |
| 5 | Rehearse | Backup video recorded, TalkBack pass, external security look, judges' one-pager updated |

## After the event
- **Channels and speech:** a WhatsApp or IMO bot as the input channel, and a server Bangla TTS endpoint.
- **Data model:** Alembic migrations, plus a Redis-backed rate limiter for more than one API process.
- **Staff sign-in:** WebAuthn.
- **Partners:** an NGO and partner tenant model, a pilot with [FILL IN partners or "none yet"], and an NRB collaborator [FILL IN].
- **More countries:** one folder per country under `data/countries/`.
