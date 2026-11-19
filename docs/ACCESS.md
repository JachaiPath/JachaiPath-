# Roles, permissions and privacy controls

Source of truth: `api/app/rbac.py` (default deny). It is enforced at three levels:

- **Route:** `web/proxy.ts` sends visitors without a session to sign-in.
- **Component:** `useStaff().can()` hides actions a role can't take.
- **API:** every endpoint depends on `require(module, action)`. A missing session gets 401; a missing permission gets 403 and an `access.denied` audit entry.

## What each role can do

| Area | Officer | Reviewer | Data Admin | Super Admin |
|---|---|---|---|---|
| Dashboard | view | view | view | view |
| Flagged agencies | view | view | – | view |
| Evidence records | view | view | – | view |
| Linked ads | view | view | – | view |
| Appeals | view | view, **approve** | – | view |
| Aggregated export | export | export | – | export |
| Rule tables | – | – | view, create, edit, delete (deactivate) | view |
| Users | – | – | – | view, create, edit, delete |
| Audit log | – | – | – | view, export |
| Settings | – | – | – | view, configure |
| Permission matrix | – | – | – | view |

**Cannot access:**

- **Officer:** rule changes, appeal decisions, users, audit, settings.
- **Reviewer:** the same as Officer, except appeal decisions are allowed.
- **Data Admin:** evidence, agencies, network, appeals, users, audit, settings. (They see only totals on the dashboard.)
- **Super Admin:** rule *edits* and appeal *decisions* (separation of duties).

**Workers** have no account. They can run checks, read and delete their own results (knowing the random id is the capability), draft complaints, and appeal.

## Accounts
- **Passwords:** scrypt with a per-user salt. At least 12 characters, letters and numbers, not common, and not containing the email name.
- **Sessions:** a random token in an httpOnly, SameSite=Lax cookie (`Secure` when `JP_COOKIE_SECURE=1`). Only its SHA-256 is stored. Expiry is `JP_SESSION_HOURS` (12). Sessions end on sign-out, password change, deactivation or role change.
- **Email codes:** optional per user, or required for everyone (Settings). 6 digits, 10 minutes, 5 attempts, stored hashed.
- **Password reset:** by emailed code. The response is the same whether or not the account exists.
- **Rate limits:** sign-in 10 per 15 minutes per network address and per account; checks 30 per hour per device and 120 per network; appeals 10 per hour. All configurable.

## Audit log
- **What it records:** every sign-in (success or failure), code, sign-out and password event; every rule create, update or deactivate (with before/after); every user change; settings changes; appeal decisions; evidence views; exports; denied accesses; and workers' delete-my-data requests (check id only).
- **What it doesn't record:** routine page views of totals are not logged.
- **Append-only:** database triggers refuse UPDATE and DELETE.
- **Tamper-evident:** each entry's SHA-256 covers the previous entry's hash. Admin, then Audit log, shows whether the chain is intact.
- **Addresses:** stored as a keyed hash, never raw.

## Privacy controls (rule 6)
| Control | Where |
|---|---|
| No worker identity stored | No table has worker name, phone, ID or passport fields |
| Redaction of ID (10/13/17 digits), passport (1–2 letters + 7 digits) and phone numbers, before storage and before any model call | `privacy.redact`, called first in the pipeline; appeal messages too |
| Phone numbers kept only as a keyed hash + last two digits (to link ads) | `privacy.py` |
| Image deleted after processing unless the worker turns on "keep my photo" | `runner._keep_or_delete` (also on failure) |
| Kept images deleted after the retention period (default 30 days) | `main.retention_sweep`, hourly |
| Delete my data | `DELETE /v1/checks/{id}` |
| Secrets only in environment variables (`JP_SECRET_KEY`, DB password); demo mode generates a local key in the git-ignored `var/` | `config.py` |

## Tests (api/tests)
| Requirement | Test |
|---|---|
| Each role reaches only permitted routes and API calls | `test_access.py::test_role_matrix` (4 roles × 15 endpoints) |
| A direct API call without the right role is rejected | `test_role_matrix`, `test_write_actions_need_the_right_role`, `test_anonymous_is_rejected_everywhere` |
| A rule-table edit creates an audit entry with before and after values | `test_audit.py::test_rule_edit_is_versioned_and_audited` |
| The audit log can't be edited or deleted | `test_audit_log_cannot_be_changed` |
| An upload containing an ID number is stored redacted | `test_privacy.py::test_stored_text_is_redacted` |
| An image is gone after processing without consent | `test_image_deleted_without_consent` |
| Rate limiting triggers on repeated anonymous requests | `test_ratelimit_passport.py::test_anonymous_checks_are_rate_limited` |
| Deactivation ends sessions immediately; OTP and reset flows | `test_deactivated_user_loses_access_immediately`, `test_otp_and_password_reset_flow` |
