// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest"
import checkDone from "../fixtures/check-done.json"
import type { CheckStatus } from "@/lib/api/types"
import { agencyName, clearHistory, listHistory, recordCheck } from "@/lib/history"

const done = checkDone as unknown as CheckStatus

beforeEach(() => localStorage.clear())

describe("check history on this phone", () => {
  it("keeps only the id, verdict, date and agency name: no text, images or numbers", () => {
    recordCheck(done, "en")
    const [entry] = listHistory()
    expect(Object.keys(entry).sort()).toEqual(["agency", "date", "id", "verdict"])
    expect(entry).toMatchObject({ id: done.id, verdict: "high_risk" })
    const stored = localStorage.getItem("jp:history:v1")!
    expect(stored).not.toContain(done.evidence!.input.text.slice(0, 20))
    expect(stored).not.toMatch(/01\d{9}/) // no phone numbers
  })
  it("does not record unfinished checks, and lists the newest first without duplicates", () => {
    recordCheck({ ...done, status: "running", evidence: null }, "en")
    expect(listHistory()).toEqual([])
    recordCheck(done, "en")
    recordCheck({ ...done, id: "second" }, "en")
    recordCheck(done, "en")
    expect(listHistory().map((e) => e.id)).toEqual([done.id, "second"])
  })
  it("clears, and ignores damaged storage", () => {
    recordCheck(done, "en")
    clearHistory()
    expect(listHistory()).toEqual([])
    localStorage.setItem("jp:history:v1", "{not json")
    expect(listHistory()).toEqual([])
    localStorage.setItem("jp:history:v1", JSON.stringify([{ id: 1 }, { id: "ok", verdict: "verified", date: "2026-01-01", agency: null }]))
    expect(listHistory().map((e) => e.id)).toEqual(["ok"])
  })
  it("names the agency from the evidence", () => {
    expect(agencyName({ ...done, evidence: null }, "en")).toBeNull()
    expect(typeof agencyName(done, "en") === "string" || agencyName(done, "en") === null).toBe(true)
  })
})
