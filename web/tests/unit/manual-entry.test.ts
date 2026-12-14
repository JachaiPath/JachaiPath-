import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { COUNTRIES } from "@/lib/countries"
import { buildManualText, emptyManualEntry, normaliseAmount } from "@/lib/manual-entry"

const filled = { ...emptyManualEntry, agencyName: "Alpha Demo Recruiting", licenceNumber: "rl-d0142", country: "SA", job: "Electrician", feeBdt: "১,৬০,০০০", date: "2026-11-01" }

describe("manual entry", () => {
  it("builds the labelled text the rules read (checked against the backend: all fields extracted)", () => {
    expect(buildManualText(filled, "en")).toEqual({
      ok: true,
      text: "Agency: Alpha Demo Recruiting\nRecruiting licence no: RL-D0142\nCountry: Saudi Arabia\nJob: Electrician\nTotal cost: 160000 taka\nDate: 2026-11-01",
    })
    const bn = buildManualText(filled, "bn")
    expect(bn.ok && bn.text).toContain("দেশ: সৌদি আরব")
    expect(bn.ok && bn.text).toContain("মোট খরচ: 160000 টাকা")
  })
  it("leaves out empty optional fields", () => {
    const r = buildManualText({ ...emptyManualEntry, licenceNumber: "RL-1", country: "QA" }, "en")
    expect(r).toEqual({ ok: true, text: "Recruiting licence no: RL-1\nCountry: Qatar" })
  })
  it("needs an agency name or licence number, and a known country", () => {
    const r = buildManualText(emptyManualEntry, "en")
    expect(r).toEqual({ ok: false, errors: { agencyName: "needAgencyOrLicence", country: "countryRequired" } })
    expect(buildManualText({ ...filled, country: "XX" }, "en")).toMatchObject({ ok: false, errors: { country: "countryRequired" } })
  })
  it("checks the fee and the date", () => {
    expect(buildManualText({ ...filled, feeBdt: "a lot" }, "en")).toMatchObject({ ok: false, errors: { feeBdt: "feeInvalid" } })
    expect(buildManualText({ ...filled, feeBdt: "0" }, "en")).toMatchObject({ ok: false, errors: { feeBdt: "feeInvalid" } })
    expect(buildManualText({ ...filled, date: "2999-01-01" }, "en")).toMatchObject({ ok: false, errors: { date: "dateFuture" } })
  })
  it("reads Bangla digits, separators and currency words in amounts", () => {
    expect(normaliseAmount("৳ ৪,৫০,০০০ টাকা")).toBe("450000")
    expect(normaliseAmount("Tk 1,60,000")).toBe("160000")
  })
  it("offers exactly the countries in data/countries, with the same names", () => {
    const dir = join(__dirname, "../../../data/countries")
    const fromData = readdirSync(dir).map((code) => {
      const c = JSON.parse(readFileSync(join(dir, code, "country.json"), "utf8"))
      return { code: c.code, name: c.name }
    })
    expect([...COUNTRIES].sort((a, b) => a.code.localeCompare(b.code))).toEqual(fromData.sort((a, b) => a.code.localeCompare(b.code)))
  })
})
