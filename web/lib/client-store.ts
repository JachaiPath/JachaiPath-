"use client"

import type { CheckStatus } from "@/lib/api/types"

/**
 * Things kept on the worker's own phone (never on the server):
 * - consent to the first-use notice
 * - the preview of the image they uploaded (so it shows next to the result)
 * - the last few finished results, so they open without internet
 * Every access is wrapped: storage may be blocked or full.
 */

const CONSENT = "jp:consent:v1"
const PREVIEW = (id: string) => `jp:preview:${id}`
const RESULTS = "jp:results"
const MAX_RESULTS = 5

export type Preview =
  | { kind: "image"; dataUrl: string }
  | { kind: "sample"; url: string }
  | { kind: "pdf"; name: string }
  | { kind: "text"; text: string }

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* full or blocked: the app still works, just without this convenience */
  }
}

export const hasConsent = () => read<boolean>(CONSENT) === true
export const giveConsent = () => write(CONSENT, true)

const tokenKey = (id: string) => `jp:delete:${id}`
const sessionTokens = new Map<string, string>()
export function rememberOwner(id: string, token: string) {
  sessionTokens.set(id, token)
  write(tokenKey(id), token)
}
export const ownerToken = (id: string) => sessionTokens.get(id) ?? read<string>(tokenKey(id)) ?? undefined

export function forgetPreview(id: string) {
  try { localStorage.removeItem(PREVIEW(id)) } catch {}
}

export const savePreview = (id: string, p: Preview) => write(PREVIEW(id), p)
export const loadPreview = (id: string) => read<Preview>(PREVIEW(id))

export function cacheResult(status: CheckStatus): void {
  if (status.status !== "done") return
  const list = (read<CheckStatus[]>(RESULTS) ?? []).filter((s) => s.id !== status.id)
  list.unshift(status)
  const kept = list.slice(0, MAX_RESULTS)
  for (const old of list.slice(MAX_RESULTS)) {
    try {
      localStorage.removeItem(PREVIEW(old.id))
    } catch {}
  }
  write(RESULTS, kept)
}
export const cachedResult = (id: string) => (read<CheckStatus[]>(RESULTS) ?? []).find((s) => s.id === id) ?? null

export function forgetCheck(id: string): void {
  sessionTokens.delete(id)
  try { localStorage.removeItem(tokenKey(id)) } catch {}
  write(RESULTS, (read<CheckStatus[]>(RESULTS) ?? []).filter((s) => s.id !== id))
  try {
    localStorage.removeItem(PREVIEW(id))
  } catch {}
}
