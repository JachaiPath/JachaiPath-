import { describe, expect, it } from "vitest"
import { verdictMeta } from "@/components/verdict/verdict-meta"
import { VERDICT_STATES } from "@/lib/api/types"
import bn from "@/lib/i18n/dictionaries/bn"
import en from "@/lib/i18n/dictionaries/en"

describe("verdict to style mapping", () => {
  it("covers exactly the three verdicts", () => {
    expect(Object.keys(verdictMeta).sort()).toEqual([...VERDICT_STATES].sort())
  })
  it("uses green, amber and red tokens in that order", () => {
    expect(verdictMeta.verified.text).toBe("text-verified")
    expect(verdictMeta.could_not_verify.text).toBe("text-unverified")
    expect(verdictMeta.high_risk.text).toBe("text-risk")
  })
  it("never relies on colour alone: each verdict has its own icon shape and a label in both languages", () => {
    const icons = new Set(VERDICT_STATES.map((s) => verdictMeta[s].icon))
    expect(icons.size).toBe(3)
    for (const s of VERDICT_STATES) {
      expect(bn.verdict[s].label.length).toBeGreaterThan(0)
      expect(en.verdict[s].label.length).toBeGreaterThan(0)
    }
    expect(en.verdict.could_not_verify.label).toBe("Could not verify")
  })
})
