import type * as T from "./types"

/**
 * Everything the UI may ask the backend. Components import `api` from
 * "@/lib/api" and never call fetch themselves. Each method names its endpoint
 * (paths are relative to the API base, /api in the browser).
 */
export interface JachaiApi {
  health(): Promise<T.Health> // GET /health

  // worker
  startCheck(input: T.StartCheckInput): Promise<{ checkId: string; deleteToken: string }> // POST /v1/checks (multipart)
  getCheck(id: string): Promise<T.CheckStatus> // GET /v1/checks/{id}
  deleteCheck(id: string, token?: string): Promise<{ deleted: boolean }> // DELETE /v1/checks/{id}
  getComplaint(id: string, lang: "bn" | "en"): Promise<T.ComplaintDraft> // GET /v1/checks/{id}/complaint
  logComplaint(id: string, channel: string): Promise<void> // POST /v1/checks/{id}/complaint-events
  createAppeal(input: { checkId: string; reason: T.AppealReason; message: string }): Promise<{ referenceCode: string }> // POST /v1/appeals
  getAppeal(code: string): Promise<T.AppealStatus> // GET /v1/appeals/{code}
  coachTrades(): Promise<T.CoachTradeSummary[]> // GET /v1/coach/trades
  coachTrade(id: string): Promise<T.CoachTrade> // GET /v1/coach/trades/{id}
  coachAnswer(trade: string, question: string, answer: number | Blob, lang: "bn" | "en", signal?: AbortSignal): Promise<T.CoachAnswer>
  credentialStatus(jwt: string): Promise<{ signatureValid: boolean; revoked: boolean; errors: string[] }>
  issueDemoCredential(): Promise<T.DemoCredential> // POST /v1/passport/demo-credential
  jwks(): Promise<{ keys: T.Jwk[] }> // GET /v1/passport/jwks

  // staff
  staff: {
    login(email: string, password: string): Promise<T.LoginResult> // POST /v1/staff/auth/login
    otp(challengeId: string, code: string): Promise<T.LoginResult> // POST /v1/staff/auth/otp
    logout(): Promise<void> // POST /v1/staff/auth/logout
    me(): Promise<T.StaffMe> // GET /v1/staff/auth/me
    resetRequest(email: string): Promise<{ sent: boolean; challengeId: string }> // POST /v1/staff/auth/password-reset/request
    resetConfirm(challengeId: string, code: string, newPassword: string): Promise<void> // POST .../password-reset/confirm
    kpis(days: number): Promise<T.Kpis> // GET /v1/staff/dashboard/kpis
    trend(weeks: number): Promise<T.TrendWeek[]> // GET /v1/staff/dashboard/trend
    districts(days: number): Promise<T.Districts> // GET /v1/staff/dashboard/districts
    agencies(q: T.AgencyQuery): Promise<T.Page<T.AgencyRow>> // GET /v1/staff/agencies
    agency(id: string): Promise<T.AgencyDetail> // GET /v1/staff/agencies/{id}
    evidence(checkId: string): Promise<T.StaffEvidence> // GET /v1/staff/checks/{id}/evidence
    network(days: number): Promise<T.NetworkData> // GET /v1/staff/network
    appeals(status: string): Promise<T.StaffAppeal[]> // GET /v1/staff/appeals
    decideAppeal(id: number, decision: "upheld" | "overturned", note: string): Promise<T.StaffAppeal> // POST /v1/staff/appeals/{id}/decision
    exportUrl(days: number): string // GET /v1/staff/exports/aggregate.csv
  }

  // admin
  admin: {
    ruleTables(): Promise<T.RuleTableSummary[]> // GET /v1/admin/rules
    ruleRows(table: string): Promise<{ table: string; version: number; rows: T.RuleRowOut[] }> // GET /v1/admin/rules/{table}
    ruleHistory(table: string, rowKey: string): Promise<T.RuleRowOut[]> // GET /v1/admin/rules/{table}/{key}/history
    ruleVersions(): Promise<T.RuleVersionOut[]> // GET /v1/admin/rules/versions
    createRule(table: string, body: T.RuleWrite): Promise<T.RuleRowOut> // POST /v1/admin/rules/{table}
    updateRule(table: string, rowKey: string, body: T.RuleWrite): Promise<T.RuleRowOut> // PUT /v1/admin/rules/{table}/{key}
    deactivateRule(table: string, rowKey: string, note: string): Promise<T.RuleRowOut> // DELETE /v1/admin/rules/{table}/{key}
    users(): Promise<T.StaffUser[]> // GET /v1/admin/users
    createUser(body: { email: string; displayName: string; role: T.StaffRole; password: string }): Promise<T.StaffUser> // POST /v1/admin/users
    updateUser(id: number, patch: Partial<Pick<T.StaffUser, "role" | "active" | "displayName" | "otpEnabled">>): Promise<T.StaffUser> // PATCH /v1/admin/users/{id}
    revokeSessions(id: number): Promise<{ revoked: number }> // POST /v1/admin/users/{id}/revoke-sessions
    audit(q: T.AuditQuery): Promise<T.Page<T.AuditEntry>> // GET /v1/admin/audit
    auditVerify(): Promise<{ intact: boolean; entries: number; brokenAt: number | null }> // GET /v1/admin/audit/verify
    auditExportUrl(q: T.AuditQuery): string // GET /v1/admin/audit/export.csv
    permissions(): Promise<T.PermissionMatrix> // GET /v1/admin/permissions
    settings(): Promise<T.Settings> // GET /v1/admin/settings
    putSettings(patch: { retentionDays?: number; otpRequired?: boolean }): Promise<T.Settings> // PUT /v1/admin/settings
  }
}
