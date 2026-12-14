import type { JachaiApi } from "./client"
import type * as Schemas from "./schemas"
import { ApiError, type ApiErrorCode } from "./types"

/** Response checks (zod) load with the first API call, so pages that never call the API don't ship them. */
type SchemaName = Exclude<keyof typeof Schemas, "sourceRefSchema" | "verdictStateSchema" | "evidenceRecordSchema">
let schemas: Promise<typeof Schemas> | null = null
const loadSchemas = () => (schemas ??= import("./schemas"))

/**
 * HTTP client for the FastAPI backend. In the browser the base is "/api",
 * which Next rewrites to the API server (next.config.ts), so cookies and
 * requests stay same-origin.
 */

const DEVICE_KEY = "jp:device"

/** Random per-phone id used only for rate limiting (hashed on the server). */
function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return "no-storage"
  }
}

function statusToCode(status: number): ApiErrorCode {
  if (status === 401) return "unauthorized"
  if (status === 403) return "forbidden"
  if (status === 404) return "not_found"
  if (status === 409) return "conflict"
  if (status === 413) return "too_large"
  if (status === 429) return "rate_limited"
  if (status === 400 || status === 415 || status === 422) return "invalid_input"
  return "server"
}

function qs(params: Record<string, unknown>): string {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") u.set(k, String(v))
  }
  const s = u.toString()
  return s ? `?${s}` : ""
}

export function createHttpApi(base: string): JachaiApi {
  async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000, schemaName?: SchemaName): Promise<T> {
    const schemaModule = schemaName ? loadSchemas() : null
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new ApiError("offline")
    let res: Response
    try {
      res = await fetch(`${base}${path}`, {
        credentials: "same-origin",
        ...init,
        headers: {
          Accept: "application/json",
          ...(typeof window !== "undefined" ? { "X-Device-Id": deviceId() } : {}),
          ...init.headers,
        },
        signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      })
    } catch (e) {
      const timeout = e instanceof DOMException && e.name === "TimeoutError"
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new ApiError("offline")
      throw new ApiError(timeout ? "timeout" : "network")
    }
    if (!res.ok) {
      if (res.status === 401 && typeof window !== "undefined" &&
          (path.startsWith("/v1/admin/") || (path.startsWith("/v1/staff/") && !path.startsWith("/v1/staff/auth/")))) {
        window.dispatchEvent(new Event("jp:session-expired"))
      }
      let detail: unknown
      try {
        detail = (await res.json()).detail
      } catch {
        /* not JSON */
      }
      throw new ApiError(statusToCode(res.status), `HTTP ${res.status}`, detail)
    }
    if (res.status === 204) return undefined as T
    let body: unknown
    try {
      body = await res.json()
    } catch {
      throw new ApiError("bad_response", `Invalid JSON from ${path}`)
    }
    if (schemaName && schemaModule) {
      const parsed = (await schemaModule)[schemaName].safeParse(body)
      if (!parsed.success) {
        if (process.env.NODE_ENV === "development") console.error(`Unexpected data from ${path}`, parsed.error.issues, body)
        throw new ApiError("bad_response", `Unexpected data from ${path}`, parsed.error.issues)
      }
    }
    return body as T
  }
  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  return {
    health: () => request("/health", {}, 20_000, "healthSchema"),

    startCheck: (input) => {
      const form = new FormData()
      if (input.file) form.set("file", input.file, input.fileName ?? "offer")
      if (input.text) form.set("text", input.text)
      if (input.sampleId) form.set("sampleId", input.sampleId)
      form.set("keepImage", String(input.keepImage))
      form.set("locale", input.locale)
      form.set("consent", String(input.consent))
      return request("/v1/checks", { method: "POST", body: form }, 60_000, "startCheckSchema")
    },
    getCheck: (id) => request(`/v1/checks/${encodeURIComponent(id)}`, {}, 20_000, "checkStatusSchema"),
    deleteCheck: (id, token) => request(`/v1/checks/${encodeURIComponent(id)}`, {
      method: "DELETE", headers: token ? { "X-Delete-Token": token } : {},
    }),
    getComplaint: (id, lang) =>
      request(`/v1/checks/${encodeURIComponent(id)}/complaint${qs({ lang })}`, {}, 20_000, "complaintDraftSchema"),
    logComplaint: async (id, channel) => {
      await request(`/v1/checks/${encodeURIComponent(id)}/complaint-events`, json("POST", { channel }))
    },
    createAppeal: (input) => request("/v1/appeals", json("POST", input), 20_000, "appealCreatedSchema"),
    getAppeal: (code) => request(`/v1/appeals/${encodeURIComponent(code)}`, {}, 20_000, "appealStatusSchema"),
    coachTrades: () => request("/v1/coach/trades"),
    coachTrade: (id) => request(`/v1/coach/trades/${encodeURIComponent(id)}`),
    coachAnswer: (trade, question, answer, lang, signal) => {
      const form = new FormData()
      form.set("lang", lang)
      if (typeof answer === "number") form.set("choice", String(answer))
      else form.set("file", answer, "answer")
      const timeout = AbortSignal.timeout(typeof answer === "number" ? 20000 : 100000)
      return request(`/v1/coach/trades/${encodeURIComponent(trade)}/questions/${encodeURIComponent(question)}/answer`,
        { method: "POST", body: form, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    },
    credentialStatus: (jwt) => request("/v1/passport/verify", json("POST", { presentation: jwt })),
    issueDemoCredential: () => request("/v1/passport/demo-credential", { method: "POST" }),
    jwks: () => request("/v1/passport/jwks"),

    staff: {
      login: (email, password) => request("/v1/staff/auth/login", json("POST", { email, password })),
      otp: (challengeId, code) => request("/v1/staff/auth/otp", json("POST", { challengeId, code })),
      logout: async () => {
        await request("/v1/staff/auth/logout", { method: "POST" })
      },
      me: () => request("/v1/staff/auth/me"),
      resetRequest: (email) => request("/v1/staff/auth/password-reset/request", json("POST", { email })),
      resetConfirm: async (challengeId, code, newPassword) => {
        await request("/v1/staff/auth/password-reset/confirm", json("POST", { challengeId, code, newPassword }))
      },
      kpis: (days) => request(`/v1/staff/dashboard/kpis${qs({ days })}`),
      trend: (weeks) => request(`/v1/staff/dashboard/trend${qs({ weeks })}`),
      districts: (days) => request(`/v1/staff/dashboard/districts${qs({ days })}`),
      agencies: (q) => request(`/v1/staff/agencies${qs({ ...q })}`),
      agency: (id) => request(`/v1/staff/agencies/${encodeURIComponent(id)}`),
      evidence: (checkId) => request(`/v1/staff/checks/${encodeURIComponent(checkId)}/evidence`),
      network: (days) => request(`/v1/staff/network${qs({ days })}`),
      appeals: (status) => request(`/v1/staff/appeals${qs({ status })}`),
      decideAppeal: (id, decision, note) =>
        request(`/v1/staff/appeals/${id}/decision`, json("POST", { decision, note })),
      exportUrl: (days) => `${base}/v1/staff/exports/aggregate.csv${qs({ days })}`,
    },

    admin: {
      ruleTables: () => request("/v1/admin/rules"),
      ruleRows: (table) => request(`/v1/admin/rules/${encodeURIComponent(table)}`),
      ruleHistory: (table, key) =>
        request(`/v1/admin/rules/${encodeURIComponent(table)}/${encodeURIComponent(key)}/history`),
      ruleVersions: () => request("/v1/admin/rules/versions"),
      createRule: (table, body) => request(`/v1/admin/rules/${encodeURIComponent(table)}`, json("POST", body)),
      updateRule: (table, key, body) =>
        request(`/v1/admin/rules/${encodeURIComponent(table)}/${encodeURIComponent(key)}`, json("PUT", body)),
      deactivateRule: (table, key, note) =>
        request(`/v1/admin/rules/${encodeURIComponent(table)}/${encodeURIComponent(key)}${qs({ note })}`, {
          method: "DELETE",
        }),
      users: () => request("/v1/admin/users"),
      createUser: (body) => request("/v1/admin/users", json("POST", body)),
      updateUser: (id, patch) => request(`/v1/admin/users/${id}`, json("PATCH", patch)),
      revokeSessions: (id) => request(`/v1/admin/users/${id}/revoke-sessions`, { method: "POST" }),
      audit: (q) => request(`/v1/admin/audit${qs({ ...q })}`),
      auditVerify: () => request("/v1/admin/audit/verify"),
      auditExportUrl: (q) => `${base}/v1/admin/audit/export.csv${qs({ ...q })}`,
      permissions: () => request("/v1/admin/permissions"),
      settings: () => request("/v1/admin/settings"),
      putSettings: (patch) => request("/v1/admin/settings", json("PUT", patch)),
    },
  }
}
