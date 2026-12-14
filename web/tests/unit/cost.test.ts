import { describe, expect, it } from "vitest"
import { barShare, costGap } from "@/lib/cost"

describe("costGap", () => {
  it("works out the gap when the fee is above the legal ceiling", () => {
    expect(costGap(450_000, 165_000)).toEqual({ differenceBdt: 285_000, multiple: 2.73, feeShare: 1, ceilingShare: 165_000 / 450_000 })
  })
  it("gives a negative gap below the ceiling", () => {
    const g = costGap(160_000, 165_000)!
    expect(g.differenceBdt).toBe(-5_000)
    expect(g.multiple).toBe(0.97)
    expect(g.ceilingShare).toBe(1)
  })
  it("is zero at exactly the ceiling", () => {
    expect(costGap(165_000, 165_000)?.differenceBdt).toBe(0)
  })
  it("refuses impossible inputs instead of dividing by zero", () => {
    expect(costGap(100, 0)).toBeNull()
    expect(costGap(-1, 100)).toBeNull()
    expect(costGap(Number.NaN, 100)).toBeNull()
  })
})

describe("barShare", () => {
  it("scales against the largest value and keeps a small bar visible", () => {
    expect(barShare(50, 100)).toBe(0.5)
    expect(barShare(1, 1000)).toBe(0.02)
    expect(barShare(200, 100)).toBe(1)
    expect(barShare(0, 100)).toBe(0)
    expect(barShare(5, 0)).toBe(0)
  })
})
