import type { CheckStatus, VerdictState } from "@/lib/api/types"

/**
 * "My checks" on this phone: only the check id, verdict, date and agency name. No images, no
 * offer text, no numbers. Every access is wrapped: storage may be blocked or full.
 */
export interface HistoryEntry {
  id: string
  verdict: VerdictState
  date: string // ISO
  agency: string | null
}

const KEY = "jp:history:v1"
const MAX = 50

function load(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? list.filter(isEntry) : []
  } catch {
    return []
  }
}
function save(list: HistoryEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* blocked or full: history is a convenience only */
  }
}
function isEntry(x: unknown): x is HistoryEntry {
  const e = x as HistoryEntry
  return !!e && typeof e.id === "string" && ["verified", "could_not_verify", "high_risk"].includes(e.verdict) && typeof e.date === "string"
}

/** The agency name the rules matched, else the one read from the offer. */
export function agencyName(status: CheckStatus, lang: "bn" | "en"): string | null {
  const ev = status.evidence
  if (!ev) return null
  const licence = ev.steps.find((s) => s.step === "check_licence")?.card as { match?: { name?: { bn: string; en: string } } } | undefined
  if (licence?.match?.name) return licence.match.name[lang]
  const read = ev.extracted?.agency_name?.value
  return typeof read === "string" && read.trim() ? read.trim().slice(0, 120) : null
}

export function recordCheck(status: CheckStatus, lang: "bn" | "en"): void {
  if (status.status !== "done" || !status.evidence) return
  const entry: HistoryEntry = {
    id: status.id,
    verdict: status.evidence.verdict.state,
    date: status.completedAt ?? status.createdAt,
    agency: agencyName(status, lang),
  }
  save([entry, ...load().filter((e) => e.id !== status.id)].slice(0, MAX))
}

export const listHistory = (): HistoryEntry[] => load()
export const removeFromHistory = (id: string) => save(load().filter((e) => e.id !== id))
export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
