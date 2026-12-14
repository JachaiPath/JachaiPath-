import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { HELPLINES } from "@/lib/helplines"

describe("help numbers", () => {
  it("match the phone rows in data/rules/complaint_channels.json, including the verified flag", () => {
    const table = JSON.parse(readFileSync(join(__dirname, "../../../data/rules/complaint_channels.json"), "utf8"))
    const phones = table.rows.filter((r: { kind: string; value: string | null }) => r.kind === "phone" && r.value)
    expect(HELPLINES).toEqual(phones.map((r: { row_key: string; value: string; verified: boolean }) => ({ key: r.row_key, tel: r.value, verified: r.verified })))
  })
})
