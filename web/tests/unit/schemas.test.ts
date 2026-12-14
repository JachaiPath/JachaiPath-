import { describe, expect, it } from "vitest"
import checkDone from "../fixtures/check-done.json"
import complaint from "../fixtures/complaint-bn.json"
import health from "../fixtures/health.json"
import { checkStatusSchema, complaintDraftSchema, healthSchema, startCheckSchema } from "@/lib/api/schemas"

describe("response schemas (fixtures are real backend output)", () => {
  it("accept a finished check, its complaint draft and /health", () => {
    expect(checkStatusSchema.safeParse(checkDone).success).toBe(true)
    expect(complaintDraftSchema.safeParse(complaint).success).toBe(true)
    expect(healthSchema.safeParse(health).success).toBe(true)
  })

  it("accept a check that is still running (no evidence yet)", () => {
    const running = { ...checkDone, status: "running", evidence: undefined, completedAt: null }
    expect(checkStatusSchema.safeParse(running).success).toBe(true)
  })

  it("tolerate new optional fields from the server", () => {
    expect(checkStatusSchema.safeParse({ ...checkDone, somethingNew: 1 }).success).toBe(true)
  })

  it("refuse a finished check without evidence, a bad step and a source without a date", () => {
    expect(checkStatusSchema.safeParse({ ...checkDone, evidence: null }).success).toBe(false)
    expect(checkStatusSchema.safeParse({ ...checkDone, steps: [{ id: "guess", status: "done", outcome: "ok" }] }).success).toBe(false)
    const noDate = structuredClone(checkDone)
    delete (noDate.evidence.sources[0] as { sourceDate?: string }).sourceDate
    expect(checkStatusSchema.safeParse(noDate).success).toBe(false)
  })

  it("require both ids when a check starts", () => {
    expect(startCheckSchema.safeParse({ checkId: "a", deleteToken: "b" }).success).toBe(true)
    expect(startCheckSchema.safeParse({ checkId: "a" }).success).toBe(false)
  })
})
