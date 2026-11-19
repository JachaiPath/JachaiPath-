# Product requirements: JachaiPath (যাচাইপথ)

## Goal
Help Bangladeshi migrant workers and their families spot risky overseas job offers *before they pay*. They send a photo, PDF or text of an offer; JachaiPath checks the agency licence, the legal cost ceiling, route warnings and pressure wording, then explains the result in Bangla (text and voice), with evidence and a ready complaint draft.

## Non-goals (this build)
- Deciding whether an agency is guilty of anything. Results are signals, never accusations.
- Payments or worker accounts. Workers are never charged and never sign in.
- Replacing official grievance channels. JachaiPath points to them.
- Any country beyond those in `data/countries/` without a verified ceiling.

## Personas
| Persona | Needs |
|---|---|
| Rafiq, 24, about to pay an agent; cheap Android phone, patchy data, reads Bangla slowly | One clear action, big buttons, the answer read aloud, what to do next |
| His mother, helping from the village | The same result shared on WhatsApp as an image or link |
| Officer at a government or NGO desk | Which agencies keep appearing in risky offers, the evidence behind each, export for a report |
| Reviewer | Decide appeals quickly with the evidence in front of them |
| Data Admin | Keep the licence snapshot, cost ceilings and route rules correct, with sources |
| Super Admin | Manage accounts and settings; audit everything |

## User stories and acceptance criteria

### Check (core)
| Story | Acceptance criteria | Status |
|---|---|---|
| As a worker I can send a photo, PDF or pasted text of an offer | Camera, gallery, PDF and paste options; drag-and-drop on desktop; photos are compressed in the browser to ≤ 1600 px; consent is shown once before the first upload and the API rejects uploads without it | Done |
| I can watch the check happen | Six steps tick as they finish, with screen-reader announcements | Done |
| I get one of exactly three results | Verified / Could not verify / High-risk signals, each with its own icon, colour and label | Done |
| I can see why | Signals with reasons; what is missing and what I can do; extracted fields next to my image; evidence cards (licence, cost vs ceiling bars, months of wages, route, wording), each with source, date, verified flag and rule version | Done |
| I can hear it | "Listen in Bangla" uses the phone's Bangla voice; if none exists, the screen says so | Done (server TTS: roadmap) |
| I can act | Editable complaint draft (not stored), share link, save as image, appeal link | Done |
| I can delete my data | One button removes the check, evidence, kept image and appeals | Done |
| I can see results offline | The last 5 results stay on the phone; the app shell works offline | Done |

### Coach (thin)
| Story | Acceptance criteria | Status |
|---|---|---|
| Practise for the Saudi skill test in Bangla | One trade (electrician) labelled "unofficial practice"; read-aloud; tap or voice answer; instant feedback; readiness meter kept on the phone | Done (demo questions, [VERIFY] against the official blueprint) |

### Passport (thin)
| Story | Acceptance criteria | Status |
|---|---|---|
| Hold one verifiable skill credential | W3C VC 2.0 as SD-JWT (ES256) from a demo issuer; stored only on the phone | Done (demo issuer, [FILL IN] real issuer) |
| Choose what to share via QR | Select fields; QR carries only the chosen disclosures | Done |
| Employer verifies | Public page checks the signature in the browser; tampering shows "Signature invalid" | Done |

### Officer dashboard
| Story | Acceptance criteria | Status |
|---|---|---|
| See the picture | KPI tiles, weekly trend by verdict, result mix, agency-office districts, top agencies; 28/84/180-day filter | Done |
| Find agencies | Search, filter, sort, paginate; detail drawer with licence source, signals, linked agencies and evidence | Done |
| See linked ads | Graph of ads sharing a phone hash or text template, plus an accessible list view | Done |
| Decide appeals | Queue for everyone; only Reviewers can decide; decisions audited and shown to the worker | Done |
| Export | Aggregated CSV, no individual data | Done |

### Administration
| Story | Acceptance criteria | Status |
|---|---|---|
| Maintain rule tables | Create, edit and deactivate with source name, URL, date, verified flag and change note; every change is a new version and an audit entry | Done |
| Manage users | Create, change role, deactivate (sessions end at once), toggle email code, revoke sessions | Done |
| Audit | Search, filter, export; hash-chain check | Done |

## Success metrics (to measure in a pilot; no numbers claimed yet)
- Share of checks that end "Could not verify" because of unreadable input (goal: falls as OCR improves)
- High-risk precision and recall on the team's labelled ad set ([FILL IN] once built)
- Median time to verdict on a CPU-only server
- Complaint drafts produced per high-risk result
- Appeals overturned (a quality signal for the rules)

## Out of scope / later
Real agency list ingestion, more countries' ceilings, server Bangla TTS, worker-side WhatsApp bot, multi-tenant NGO setup and Alembic migrations. See [ROADMAP.md](ROADMAP.md).
