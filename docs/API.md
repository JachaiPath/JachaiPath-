# API reference

- **Base URL:** the API server (e.g. `http://localhost:8000`). The browser reaches it as `/api/...` through the Next.js rewrite.
- **Format:** JSON in camelCase. Live schema: `/docs` (Swagger) and `/openapi.json`.
- **Errors:** `{"detail": "<code>"}` with HTTP 400 / 401 / 403 / 404 / 409 / 413 / 415 / 422 / 429.

## Public (no account; the "Role" column says what limits apply)

| Method & path | Role | Purpose |
|---|---|---|
| `GET /health` | anyone | Status, demo mode, `profile`, `worker` (mode, heartbeat alive), and `models`: per task the implementation, model id, available/loaded and the reason when unavailable |
| `GET /ready` | anyone | HTTP 200 when the DB, worker and required OCR/extraction tasks are available. HTTP 503 includes diagnostic fields when unavailable. |
| `GET /v1/samples` | anyone | Built-in demo sample ids |
| `POST /v1/checks` | anonymous, rate-limited per device + IP | Start a check. Multipart: exactly one of `file` (image or PDF, ≤ 8 MB), `text` (≤ 8000 chars), `sampleId`; plus `consent=true` (required), `keepImage`, `locale`. Returns `202 {checkId, deleteToken}`. Keep the private token on the submitting device |
| `GET /v1/checks/{id}` | holder of the id | `{status, steps[], evidence?}`. Poll until `status` is `done` or `failed` |
| `DELETE /v1/checks/{id}` | submitting device | Send `X-Delete-Token` for new checks. Deletes the check, linked records, uploaded files and generated check audio. HTTP 409 asks the owner to retry if processing is active. Pre-migration checks keep ID-only deletion. |
| `GET /v1/checks/{id}/complaint?lang=bn` | holder of the id | Complaint draft built from the evidence (not stored) + complaint channels with their sources |
| `POST /v1/checks/{id}/complaint-events` | holder of the id | Count that a draft was copied, shared or downloaded (channel only) |
| `POST /v1/appeals` | anonymous, rate-limited | `{checkId, reason, message}`. The message is redacted. Returns `{referenceCode}` |
| `GET /v1/appeals/{code}` | holder of the code | Appeal status and the officer's note |
| `GET /v1/coach/trades` | anyone | Practice trades |
| `GET /v1/coach/trades/{id}` | anyone | Questions (demo, unofficial) |
| `GET /v1/coach/trades/{id}/questions/{qid}/audio?lang=bn` | anyone | The question and its numbered options spoken (MP3), from cached clips; 409 `audio_clip_missing` with a message if any clip is missing |
| `POST /v1/coach/trades/{id}/questions/{qid}/answer` | anyone, 60 spoken answers/hour per IP | Form: `choice` (option index) **or** `file` (a spoken answer: wav, ogg/opus, webm, mp3, m4a, flac; ≤ 5 MB) + `lang`. Returns `chosen`, `correct`, `understood`, `answer`, `explain`, and for audio the `transcript`, `matchedBy` (`ordinal`, `text`, `unclear`) and STT model/confidence. Unclear speech gives `understood: false`, never a guess. The recording is deleted after transcription. 503 `speech_unavailable` if no STT model |
| `GET /v1/checks/{id}/audio?lang=bn` | anyone with the id | The verdict read aloud (MP3): fixed sentences only (verdict, each signal's title, each missing item and its action). All or nothing: 409 `audio_clip_missing` with a Bangla/English message if a clip is missing; on the gpu profile missing clips are synthesised first |
| `POST /v1/passport/demo-credential` | anonymous, rate-limited | Issue a fictional SD-JWT credential in demo mode only |
| `GET /v1/passport/jwks` | anyone | Issuer public key (JWK) |
| `POST /v1/passport/verify` | anyone | `{presentation}` → signature, disclosed claims, errors |

### Check status and evidence record (abridged)

```json
{
  "id": "Fpk3p4Bko9Hb", "status": "done", "demo": true,
  "steps": [{"id": "read_image", "status": "done", "outcome": "ok"}, "..."],
  "evidence": {
    "verdict": {"state": "high_risk", "rule": "V1", "decisionTable": "V-1"},
    "signals": [{"code": "licence_not_active", "severity": "high",
                 "title": {"bn": "…", "en": "…"}, "reason": {"bn": "…", "en": "…"},
                 "rule": {"table": "licence_snapshot", "ruleId": "L1b-not-active", "rowVersion": 1},
                 "source": {"name": {"bn": "…", "en": "…"}, "url": null, "sourceDate": "2026-11-10",
                            "verified": false, "demo": true}}],
    "missing": [{"code": "ceiling_missing", "title": {}, "action": {}}],
    "extracted": {"licence_number": {"value": "RL-D0377", "confidence": 0.95, "method": "pattern"}},
    "ruleVersions": {"licence_snapshot": 1, "cost_ceilings": 1},
    "steps": [{"step": "check_cost", "outcome": "missing", "card": {"feeBdt": 450000}}],
    "input": {"kind": "sample", "text": "<redacted text>", "redactions": {"phones": 0, "ids": 0, "passports": 0}},
    "modelCalls": [{"kind": "ocr", "model": "tesseract", "version": "…", "latencyMs": 812, "outcome": "ok"}]
  }
}
```

The full shape is in `docs/evidence-record.schema.json`.

## Staff authentication

| Method & path | Role | Purpose |
|---|---|---|
| `POST /v1/staff/auth/login` | anyone, rate-limited | `{email, password}` → session cookie, or `{otpRequired, challengeId}` |
| `POST /v1/staff/auth/otp` | anyone, rate-limited | `{challengeId, code}` → session cookie |
| `POST /v1/staff/auth/logout` | signed in | Revoke the session |
| `GET /v1/staff/auth/me` | signed in | User, role, permission list, demo mode |
| `POST /v1/staff/auth/password-reset/request` | anyone, rate-limited | Emails a code; same answer whether or not the account exists |
| `POST /v1/staff/auth/password-reset/confirm` | holder of the code | `{challengeId, code, newPassword}`; ends all sessions |
| `POST /v1/staff/auth/change-password` | signed in | Ends the user's other sessions |

## Officer and Reviewer (`module:action` = required permission)

| Method & path | Permission | Purpose |
|---|---|---|
| `GET /v1/staff/dashboard/kpis?days=` | `dashboard:view` | Checks, high-risk share, average overcharge, median time to verdict, verdict mix; current and previous period |
| `GET /v1/staff/dashboard/trend?weeks=` | `dashboard:view` | Weekly counts by verdict |
| `GET /v1/staff/dashboard/districts?days=` | `dashboard:view` | Counts by the **agency office** district (not workers' location) |
| `GET /v1/staff/agencies?q&status&division&minHighRisk&sort&dir&page&pageSize` | `agencies:view` | Flagged agencies table |
| `GET /v1/staff/agencies/{id}` | `agencies:view` | Licence row, stats, signals, linked agencies, recent checks |
| `GET /v1/staff/checks/{id}/evidence` | `evidence:view` | Evidence record (each view is audited) |
| `GET /v1/staff/network?days=` | `network:view` | Nodes, edges and clusters of high-risk ads linked by a shared phone hash, the same agency (licence match, or name as written), or near-duplicate text (SimHash, embedding cosine, char 5-gram Jaccard); `textLinks` counts links per method, `thresholds` shows the cut-offs |
| `GET /v1/staff/appeals?status=` | `appeals:view` | Appeals queue |
| `POST /v1/staff/appeals/{id}/decision` | `appeals:approve` (Reviewer) | `{decision: upheld/overturned, note}` |
| `GET /v1/staff/exports/aggregate.csv?days=` | `exports:export` | Per-agency counts only; audited |

## Data Admin and Super Admin

| Method & path | Permission | Purpose |
|---|---|---|
| `GET /v1/admin/rules` | `rules:view` | Tables with version, row counts, unverified and demo counts |
| `GET /v1/admin/rules/versions` | `rules:view` | Change log |
| `GET /v1/admin/rules/{table}` | `rules:view` | Current rows |
| `GET /v1/admin/rules/{table}/{key}/history` | `rules:view` | Every version of a row |
| `POST /v1/admin/rules/{table}` | `rules:create` | New row (validated per table; source name, date and verified flag required) |
| `PUT /v1/admin/rules/{table}/{key}` | `rules:edit` | New version of a row (`active: false` deactivates) |
| `DELETE /v1/admin/rules/{table}/{key}?note=` | `rules:delete` | Deactivate (a new inactive version; nothing is erased) |
| `GET/POST /v1/admin/users` | `users:view` / `users:create` | List or create staff (password strength checked) |
| `PATCH /v1/admin/users/{id}` | `users:edit` | Role, active, OTP; a role or access change ends sessions immediately |
| `POST /v1/admin/users/{id}/revoke-sessions` | `users:edit` | End all of a user's sessions |
| `GET /v1/admin/audit?actor&action&entity&from&to&page` | `audit:view` | Search the audit log |
| `GET /v1/admin/audit/verify` | `audit:view` | Hash-chain integrity |
| `GET /v1/admin/audit/export.csv` | `audit:export` | CSV export (audited) |
| `GET /v1/admin/permissions` | `permissions:view` | The permission matrix |
| `GET/PUT /v1/admin/settings` | `settings:view` / `settings:configure` | Retention days, OTP required |
