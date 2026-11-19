/**
 * Minimal SD-JWT (selective disclosure) helpers for the skill passport,
 * using only Web Crypto. Mirrors api/app/passport.py.
 *   presentation = <issuer-signed JWT>~<disclosure>~...~
 */
import type { Jwk } from "@/lib/api/types"

export function b64uToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4)
  const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function bytesToB64u(bytes: ArrayBuffer): string {
  let bin = ""
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
const utf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

export function present(jwt: string, disclosures: string[]): string {
  return `${jwt}~${disclosures.join("~")}${disclosures.length ? "~" : ""}`
}

export interface VerifyResult {
  signatureValid: boolean
  disclosed: Record<string, unknown>
  unsigned: number
  hiddenCount: number
  issuer: { id: string; name?: { bn: string; en: string } } | null
  validFrom: string | null
  validUntil: string | null
  expired: boolean
  demo: boolean
  error: "malformed" | "unknown_key" | null
}

export async function verifyPresentation(presentation: string, jwks: Jwk[]): Promise<VerifyResult> {
  const out: VerifyResult = {
    signatureValid: false, disclosed: {}, unsigned: 0, hiddenCount: 0, issuer: null,
    validFrom: null, validUntil: null, expired: false, demo: false, error: null,
  }
  let header: { alg?: string; kid?: string }, payload: Record<string, unknown>, parts: string[], h: string, p: string, sig: string
  try {
    parts = presentation.trim().split("~")
    ;[h, p, sig] = parts[0].split(".")
    header = JSON.parse(utf8(b64uToBytes(h)))
    payload = JSON.parse(utf8(b64uToBytes(p)))
  } catch {
    out.error = "malformed"
    return out
  }
  const jwk = jwks.find((k) => k.kid === header.kid)
  if (header.alg !== "ES256" || !jwk) {
    out.error = "unknown_key"
    return out
  }
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  )
  try {
    out.signatureValid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      b64uToBytes(sig),
      new TextEncoder().encode(`${h}.${p}`)
    )
  } catch {
    out.signatureValid = false
  }
  if (!out.signatureValid) return out

  out.issuer = (payload.issuer as VerifyResult["issuer"]) ?? null
  out.validFrom = (payload.validFrom as string) ?? null
  out.validUntil = (payload.validUntil as string) ?? null
  out.expired = !!out.validUntil && new Date(out.validUntil).getTime() < Date.now()
  out.demo = payload.demo === true
  const digests = new Set(((payload.credentialSubject as { _sd?: string[] })?._sd ?? []) as string[])
  let matched = 0
  for (const d of parts.slice(1).filter(Boolean)) {
    const digest = bytesToB64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d)))
    if (!digests.has(digest)) {
      out.unsigned += 1
      continue
    }
    try {
      const [, name, value] = JSON.parse(utf8(b64uToBytes(d))) as [string, string, unknown]
      out.disclosed[name] = value
      matched += 1
    } catch {
      out.unsigned += 1
    }
  }
  out.hiddenCount = digests.size - matched
  return out
}
