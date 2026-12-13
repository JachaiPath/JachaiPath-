# JachaiPath: major issues

Review date: 2026-12-13. This was a fast read (about 3 minutes) of the API (`api/app`), the Compose and Docker setup, and the web API client. Line numbers refer to commit `3703054`. Each issue was found by reading the code. None were reproduced against a running stack.

## Status (updated 2026-12-13, not committed)

| # | Issue | Status |
|---|---|---|
| 1 | Published demo Super Admin | **Fixed.** Demo staff are off by default when `JP_COOKIE_SECURE=1`. Asking for them there refuses to start unless `JP_ALLOW_PUBLISHED_DEMO_STAFF=1`. When demo staff are off, existing demo accounts in the database are deactivated and their sessions revoked (`config._demo_staff`, `seed.py`). |
| 2 | Clients can fake their IP / account lockout | **Fixed.** `web/serve.mjs` rewrites `X-Forwarded-For` before Next sees it, using `TRUSTED_PROXY_HOPS`: 0 for docker-compose, 1 for the Hugging Face Space. The API reads the right-most entry and `JP_TRUST_PROXY` now defaults to off. The login limit is now per account and IP, with a 10× account-wide cap. Checked end to end: plain `server.js` forwarded a spoofed `6.6.6.6`; `serve.mjs` forwarded the real peer. |
| 3 | CSV formula injection | **Fixed.** `app/csvutil.py` is used by the audit and aggregate exports. Audit `before`/`after` are now written as JSON. |
| 4 | Shared lock slots | **Fixed.** 65,536 slots instead of 4,096. Public requests wait at most 5 s and then return `409 check_busy`; delete waits 2 s. Voice synthesis no longer holds the check lock. The worker holds a check's lock only to claim and to finish a job, never during model inference. A separate per-job `run` lock tells stale recovery that a job is still live. A check deleted mid-run is noticed when results are saved: no evidence, model calls or kept image are written, and the upload is removed. |
| 5 | Long blocking STT/TTS waits | **Partly fixed.** At most `JP_MAX_SPEECH_WAITS` (default 8) such waits run per process; beyond that the API returns `503 speech_busy`. The design is still wait-and-poll. |
| 6 | Blocking work in async `create_check` | **Fixed.** Image checks, file writes and DB work now run in the threadpool. |
| 7 | Rate limits in memory | **Fixed.** Rate limits are kept in the `rate_limits` table (migration `0004`) with a sliding-window counter and one atomic upsert per hit. They are shared by every API process and kept across restarts. The hourly retention sweep removes old windows. |
| 8 | Super Admin vs. separation of duties | **Open.** Needs a product decision: invite flow or second approver. |
| 9 | Guessable appeal references | **Fixed.** Codes are 10 characters, lookups are rate-limited (60/h per IP), and the public lookup no longer returns `checkId`. Filing an appeal still needs only the check link. |
| 10 | Checks without a delete token | **No change, intentional.** Only checks created before delete tokens existed lack a token, so no worker holds one and requiring it would make them impossible to delete. |
| 11 | Unlimited public endpoints | **Fixed** for complaint events (allow-list plus 120/h) and credential verification (120/h, revocation looked up by ID). `/health` detail is unchanged (low risk). |
| 12 | Audit date 500 | **Fixed.** Returns 422. |
| 13 | Login timing | **Fixed.** A dummy scrypt hash is checked for unknown emails. |
| 14 | TODO.md items | Unchanged. |

Tests: `api/tests/test_hardening.py` adds 14 regression tests. The two lock tests fail on the old code. The full suite passes: 94 tests in the mock profile with local SQLite. `cd web && npm run check` passes.

Docker check (mock profile, PostgreSQL, through the web server on :13000):
- All four containers became healthy, migration `0004` applied, and the demo login and a text check completed.
- 12 logins, each sending a different faked `X-Forwarded-For`, all landed on one IP key and were blocked once that address reached its limit of 10 attempts.
- The limit still applied after restarting the API and web containers.
- Five checks ran through the external worker; the one deleted right after submitting returned 404 and left no job row.

---

Severity: **Critical** = exploitable or a risk to data or privacy in a default deployment. **High** = correctness or availability problem likely to show up in real use. **Medium** = should be fixed before a pilot.

---

## Critical

### 1. Demo mode is on by default, and it publishes Super Admin credentials
- `api/app/config.py`: `JP_DEMO_MODE` and `JP_DEMO_STAFF` both default to `True`.
- `docker-compose.yml`: `JP_DEMO_MODE: ${JP_DEMO_MODE:-1}`. `.env.example` also ships `JP_DEMO_MODE=1`.
- `README.md` lists the passwords for four staff accounts, including **Super Admin** (`admin@demo.jachaipath.test`).
- **Impact:** if a deployment forgets to set `JP_DEMO_MODE=0`, anyone on the internet can sign in as Super Admin, create users, change settings and read the audit log and evidence.
- **Fix:** default `JP_DEMO_MODE` and `JP_DEMO_STAFF` to off. Refuse to start with demo staff when `JP_COOKIE_SECURE=1` or the host is not localhost. Or generate random demo passwords at seed time and print them to the log.

### 2. Clients can fake their IP, which bypasses every IP rate limit and enables account lockout
- `api/app/config.py`: `trust_proxy` defaults to `True`.
- `api/app/security.py` `client_ip()` trusts the first `X-Forwarded-For` value.
- `api/Dockerfile:35` runs uvicorn with `--forwarded-allow-ips "*"`.
- **Impact:** a client can send any `X-Forwarded-For` value and get a fresh per-IP bucket on every request. This defeats the limits on login, OTP, password reset, checks, appeals, STT and credentials. The per-device limit uses `X-Device-Id`, which the client also chooses, so the check endpoint has no real limit. Each check runs OCR and an LLM, so the worker queue can be flooded cheaply.
- The per-account login limit (`login:acct:` in `routers/staff_auth.py`) can't be bypassed this way. That makes it a **lockout tool**: 10 bad passwords per 15 minutes locks out any staff member, including the Super Admin.
- **Fix:** default `JP_TRUST_PROXY=0`. Trust `X-Forwarded-For` only from a configured proxy CIDR, and take the right-most untrusted hop. Replace the hard per-account lock with a growing delay or a CAPTCHA.

### 3. CSV formula injection in the audit export
- `routers/staff_auth.py` `login()` writes the **attacker-supplied email** to the audit log as `actor_email` when a login fails.
- `routers/admin.py` `audit_export()` writes `actor_email`, `before` and `after` straight into CSV with no escaping.
- **Impact:** an anonymous attacker can try to log in with an "email" like `=HYPERLINK(...)` or `=cmd|...`. When a Super Admin opens the exported CSV in Excel or LibreOffice, the formula runs.
- **Fix:** prefix any cell that starts with `= + - @ \t \r` with a `'`. Do the same in `exports/aggregate.csv` (`routers/staff.py`) as a precaution; its fields come from agency and rule data, not from anonymous users.

---

## High

### 4. Lock slots are shared between unrelated checks and held for a whole model run
- `api/app/jobs.py` `work_lock()` hashes each key into only **4096 slots** (`[:3]` hex). `execute()` holds the lock for the entire job, including OCR, LLM calls of up to `LLM_TIMEOUT_S=90` each, and TTS.
- Public endpoints take the same lock: `DELETE /v1/checks/{id}` (timeout 0), `GET .../audio`, `POST .../complaint-events` and `POST /v1/appeals` (all with **no timeout**).
- **Impact:**
  - When two checks hash to the same slot, a worker's "delete my data" returns `409 check_busy` while someone else's check is being processed.
  - Audio, appeal and complaint requests block their threadpool thread for minutes. On the gpu profile, `GET .../audio` holds the lock while waiting up to 120 s for TTS.
  - A handful of slow requests can exhaust the default AnyIO threadpool (40 threads) and stall the whole API.
- **Fix:** lock per check ID, for example a PostgreSQL advisory lock or `SELECT ... FOR UPDATE` on the `Check` row. Hold it only for short DB transactions, not for model inference. Add timeouts to every public lock.

### 5. Long blocking waits on request threads (STT, TTS)
- `routers/public.py`: `answer_question` waits up to 90 s for STT, and `_audio_response` waits up to 120 s for TTS.
- `jobs.wait()` polls the database every 250 ms with a fresh session.
- **Impact:** each spoken answer or audio request holds a thread and makes about 360 to 480 database round trips. The STT limit is 60 per hour per (spoofable, see #2) IP, so a small number of clients can use up the threadpool and DB connections.
- **Fix:** return `202` with a job ID and let the client poll, or use LISTEN/NOTIFY. Cap concurrent STT/TTS jobs globally.

### 6. `create_check` does blocking work inside an `async` handler
- `routers/public.py` `create_check` is `async def`, but it uses a synchronous SQLAlchemy session (`get_db`), `path.write_bytes()`, PIL `verify()` and `submit()`. In inline mode `submit()` can run the pipeline synchronously (`JP_SYNC_CHECKS`).
- **Impact:** an 8 MB upload, or a slow database, blocks the **event loop** and freezes every in-flight request on that process.
- **Fix:** make it a plain `def` handler, or move the file, image and DB work into `run_in_threadpool`.

### 7. Rate limits live in memory, in one process
- `api/app/ratelimit.py` stores hits in a per-process dict.
- **Impact:** limits reset on every restart and multiply with the number of API replicas or uvicorn workers. Together with #2, there is effectively no abuse protection on a public deployment. The module docstring already says this; it is listed here because it is a release blocker.
- **Fix:** use Redis, or a PostgreSQL table with a sliding window.

### 8. Super Admin can get around separation of duties
- `api/app/rbac.py` says the Super Admin "does not edit rule tables or decide appeals".
- `routers/admin.py` `create_user` / `update_user` let a Super Admin create a `data_admin` or `reviewer` account with a password they choose, or change any other user's role.
- **Impact:** one person can change rule tables or approve appeals through a second account. The intended separation of duties only exists as an audit trail.
- **Fix:** require a second approver for role grants, or send an emailed invite so the admin never knows the password. Flag privilege changes clearly in the audit UI.

---

## Medium

### 9. Appeal references can be guessed and lead to the full evidence
- `GET /v1/appeals/{code}` has **no rate limit**. The code is `AP-` plus 6 characters from a 32-letter alphabet (about 1e9 possibilities), and the response contains `checkId`.
- `GET /v1/checks/{checkId}` then returns the whole evidence record to anyone.
- `POST /v1/appeals` needs only the `checkId`, not the delete token, so anyone who has a shared result link can file appeals for it.
- **Fix:** rate-limit the lookup, make reference codes longer, and don't return `checkId`. Require the owner token to file an appeal, or mark appeals filed by link holders differently.

### 10. Checks with no delete token can be deleted by anyone
- `routers/public.py` `delete_my_data`: `if check.delete_token_hash and not compare_digest(...)`. A check without a token hash (legacy or older rows) can be deleted with no token.
- **Fix:** refuse deletion when there is no token hash, or limit it to staff.

### 11. Public endpoints with no limits
- `POST /v1/checks/{id}/complaint-events` has no rate limit and accepts any `channel` string, so the `Complaint` table can be filled at will and the complaint statistics on the officer dashboard can be skewed.
- `POST /v1/passport/verify` has no rate limit and loads **every** revoked JTI on each call.
- `GET /health` is public and exposes model names, worker ID, profile and queue age.
- **Fix:** add rate limits, check `channel` against the configured channels, look up revocation by JTI, and keep `/health` details internal.

### 12. Bad dates in the audit filter cause a 500
- `routers/admin.py` `_audit_query` calls `datetime.fromisoformat()` on the raw query string. Invalid input raises `ValueError` and returns a 500, not a 422.

### 13. Login timing reveals which emails are staff accounts
- `staff_auth.login` only runs scrypt when the user exists. Unknown emails return noticeably faster, which lets an attacker find staff accounts, even though the reset endpoint is careful not to reveal them.
- **Fix:** verify against a dummy hash when the user doesn't exist.

### 14. Open TODO items that block release (from `TODO.md`)
- B05: periodic stale-job recovery. `requeue_stale` exists, but backlog behaviour and UI recovery are unproven.
- B09: regression tests for offline deletion, cache isolation and worker restart.
- C08: real credential issuer trust and revocation for the passport feature.
- D02 to D10: all UX, accessibility, Bangla review and performance budget checks are still open.
- Real-world figures (cost ceiling, hotline) are still marked *unverified*. A "Verified" verdict should not depend on unverified rule rows; check `rules_store.usable_for_ok`.

---

## Suggested order
1. #1, #2 and #3. Each is a small config or code change, and they are the issues an attacker can use today.
2. #4, #5 and #6, the locking and blocking work. These decide whether the app stays up during a live demo or pilot under load.
3. #7 and #8 before more than one API replica or a real staff roster.
4. The rest as part of the pilot hardening.
