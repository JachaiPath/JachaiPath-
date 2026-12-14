import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import checkDone from "../fixtures/check-done.json"
import complaint from "../fixtures/complaint-bn.json"
import { createHttpApi } from "@/lib/api/http"
import { ApiError } from "@/lib/api/types"

const api = createHttpApi("/api")
const fetchMock = vi.fn()

function reply(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("navigator", { onLine: true })
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

async function codeOf(p: Promise<unknown>) {
  try {
    await p
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError)
    return (e as ApiError).code
  }
  throw new Error("expected the call to fail")
}

describe("API client", () => {
  it("calls the real route and returns a valid finished check", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, checkDone))
    const status = await api.getCheck(checkDone.id)
    expect(fetchMock).toHaveBeenCalledWith(`/api/v1/checks/${checkDone.id}`, expect.objectContaining({ credentials: "same-origin" }))
    expect(status.evidence?.verdict.state).toBe("high_risk")
  })

  it("rejects a finished check without its evidence (no verdict without sources)", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { ...checkDone, evidence: null }))
    expect(await codeOf(api.getCheck("x"))).toBe("bad_response")
  })

  it("rejects an unknown verdict state", async () => {
    const bad = structuredClone(checkDone)
    ;(bad.evidence.verdict as { state: string }).state = "scam"
    fetchMock.mockResolvedValueOnce(reply(200, bad))
    expect(await codeOf(api.getCheck("x"))).toBe("bad_response")
  })

  it("rejects a body that is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>proxy error</html>", { status: 200 }))
    expect(await codeOf(api.getCheck("x"))).toBe("bad_response")
  })

  it("sends a check as multipart with consent and returns the ids", async () => {
    fetchMock.mockResolvedValueOnce(reply(202, { checkId: "abc", deleteToken: "tok" }))
    const out = await api.startCheck({ text: "offer", keepImage: false, locale: "bn", consent: true })
    expect(out).toEqual({ checkId: "abc", deleteToken: "tok" })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/v1/checks")
    expect(init.method).toBe("POST")
    const form = init.body as FormData
    expect(form.get("text")).toBe("offer")
    expect(form.get("consent")).toBe("true")
  })

  it.each([
    [413, "too_large"],
    [415, "invalid_input"],
    [422, "invalid_input"],
    [429, "rate_limited"],
    [404, "not_found"],
    [500, "server"],
    [503, "server"],
  ])("maps HTTP %i to %s", async (status, code) => {
    fetchMock.mockResolvedValueOnce(reply(status, { detail: "x" }))
    expect(await codeOf(api.startCheck({ text: "t", keepImage: false, locale: "en", consent: true }))).toBe(code)
  })

  it("reports a network failure and a timeout", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"))
    expect(await codeOf(api.getCheck("x"))).toBe("network")
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"))
    expect(await codeOf(api.getCheck("x"))).toBe("timeout")
  })

  it("reports offline without calling the server", async () => {
    vi.stubGlobal("navigator", { onLine: false })
    expect(await codeOf(api.getCheck("x"))).toBe("offline")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("validates the complaint draft", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, complaint))
    const d = await api.getComplaint("x", "bn")
    expect(d.channels.length).toBeGreaterThan(0)
    fetchMock.mockResolvedValueOnce(reply(200, { subject: "s" }))
    expect(await codeOf(api.getComplaint("x", "bn"))).toBe("bad_response")
  })
})
