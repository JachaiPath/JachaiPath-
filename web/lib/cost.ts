/**
 * Display maths for the cost card. The decision (over the limit or not) is the rules' and comes
 * from the server (`overchargeBdt`); this only works out bar lengths and the gap to show.
 */
export interface CostGap {
  /** fee minus legal ceiling; negative when the fee is below the ceiling */
  differenceBdt: number
  /** fee as a multiple of the ceiling, rounded to 2 places */
  multiple: number
  /** bar lengths, 0..1, relative to the larger of the two */
  feeShare: number
  ceilingShare: number
}

export function costGap(feeBdt: number, ceilingBdt: number): CostGap | null {
  if (!Number.isFinite(feeBdt) || !Number.isFinite(ceilingBdt) || feeBdt < 0 || ceilingBdt <= 0) return null
  const max = Math.max(feeBdt, ceilingBdt)
  return {
    differenceBdt: Math.round(feeBdt - ceilingBdt),
    multiple: Math.round((feeBdt / ceilingBdt) * 100) / 100,
    feeShare: feeBdt / max,
    ceilingShare: ceilingBdt / max,
  }
}

/** Share of the largest value, for bar widths. Never NaN; at least `min` so a bar stays visible. */
export function barShare(value: number, max: number, min = 0.02): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value <= 0) return 0
  return Math.max(min, Math.min(1, value / max))
}
