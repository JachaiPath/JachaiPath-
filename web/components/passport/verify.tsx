"use client"

import { BadgeCheck, CircleX, Loader2, RotateCcw, ShieldQuestion } from "lucide-react"
import { useEffect, useState } from "react"
import { DemoDataBadge } from "@/components/evidence/demo-data-badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatDate } from "@/lib/format"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { verifyPresentation, type VerifyResult } from "@/lib/sdjwt"
import { cn } from "@/lib/utils"

type FieldKey = "holderName" | "trade" | "level" | "assessedOn" | "testCentre" | "result"

function valueText(v: unknown, lang: "bn" | "en"): string {
  if (v && typeof v === "object" && "bn" in v) return (v as { bn: string; en: string })[lang]
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v, lang)
  return String(v)
}

/** Public verify page: checks the SD-JWT signature in the browser (no QR library here). */
export function VerifyCredential() {
  const t = useSection("passport").verify
  const fields = useSection("passport").fields
  const { lang } = useI18n()
  const [original, setOriginal] = useState<string | null | undefined>(undefined)
  const [presentation, setPresentation] = useState<string | null>(null)
  const [result, setResult] = useState<(VerifyResult & { revoked: boolean }) | null>(null)
  const [keyError, setKeyError] = useState(false)

  useEffect(() => {
    const read = () => {
      const m = window.location.hash.match(/vc=([^&]+)/)
      const p = m ? decodeURIComponent(m[1]) : null
      setOriginal(p)
      setPresentation(p)
    }
    read()
    window.addEventListener("hashchange", read)
    return () => window.removeEventListener("hashchange", read)
  }, [])

  useEffect(() => {
    if (!presentation) return
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult(null)
    setKeyError(false)
    api
      .jwks()
      .then((j) => verifyPresentation(presentation, j.keys))
      .then(async (r) => {
        // Only send the signed token. Selectively disclosed fields stay in the browser.
        const status = r.signatureValid ? await api.credentialStatus(presentation.split("~")[0]) : null
        if (alive) setResult({ ...r, signatureValid: r.signatureValid && !!status?.signatureValid,
                               revoked: status?.revoked === true })
      })
      .catch(() => alive && setKeyError(true))
    return () => {
      alive = false
    }
  }, [presentation])

  if (original === undefined) return <Skeleton className="h-64 w-full rounded-xl" />
  if (!original) {
    return (
      <p className="flex items-center gap-3 rounded-xl border bg-card p-5 text-body-lg">
        <ShieldQuestion aria-hidden="true" className="size-7 text-muted-foreground" />
        {t.none}
      </p>
    )
  }
  if (keyError) return <p role="alert" className="rounded-xl border border-unverified-border bg-unverified-soft p-5 text-body-lg">{t.keyError}</p>
  if (!result) {
    return (
      <p role="status" className="flex items-center gap-3 text-body-lg">
        <Loader2 aria-hidden="true" className="size-6 animate-spin motion-reduce:animate-none" />
        {t.checking}
      </p>
    )
  }

  const ok = result.signatureValid && !result.expired && !result.revoked && result.unsigned === 0
  const tampered = presentation !== original
  return (
    <div className="flex flex-col gap-5">
      <section
        aria-live="polite"
        className={cn("rounded-xl border-2 p-5", ok ? "border-verified-border bg-verified-soft" : "border-risk-border bg-risk-soft")}
      >
        <div className="flex items-start gap-4">
          {ok ? (
            <BadgeCheck aria-hidden="true" className="size-10 shrink-0 text-verified-solid" />
          ) : (
            <CircleX aria-hidden="true" className="size-10 shrink-0 text-risk-solid" />
          )}
          <div>
            <h2 className={cn("text-h1", ok ? "text-verified" : "text-risk")}>
              {result.revoked ? t.revoked : result.expired ? t.expired : ok ? t.valid : t.invalid}
            </h2>
            <p className="mt-1 text-body-lg">{ok ? t.validBody : !result.signatureValid ? t.invalidBody : null}</p>
          </div>
        </div>
        {result.demo && <DemoDataBadge className="mt-4" />}
        <p className="mt-3 text-sm text-muted-foreground">{t.inBrowser}</p>
      </section>

      {result.signatureValid && (
        <>
          <dl className="grid gap-3 rounded-xl border bg-card p-5 elev-1 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">{t.issuer}</dt>
              <dd className="text-body-lg font-semibold">
                {result.issuer?.name?.[lang] ?? result.issuer?.id}{" "}
                <span className="font-mono text-sm font-normal text-subtle-foreground">({result.issuer?.id})</span>
              </dd>
            </div>
            {result.validFrom && result.validUntil && (
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">{t.validity}</dt>
                <dd className="text-body">
                  {formatDate(result.validFrom, lang)} – {formatDate(result.validUntil, lang)}
                </dd>
              </div>
            )}
          </dl>
          <section aria-labelledby="shared-title" className="rounded-xl border bg-card p-5 elev-1">
            <h2 id="shared-title" className="text-h2">
              {t.shared}
            </h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {Object.entries(result.disclosed).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-muted-foreground">{fields[k as FieldKey] ?? k}</dt>
                  <dd className="text-body-lg font-semibold">{valueText(v, lang)}</dd>
                </div>
              ))}
            </dl>
            {result.hiddenCount > 0 && <p className="mt-3 text-body text-muted-foreground">{t.hidden}</p>}
            {result.unsigned > 0 && (
              <p className="mt-3 rounded-md border border-risk-border bg-risk-soft p-3 text-body">
                <strong>{t.unsigned}.</strong> {t.unsignedBody}
              </p>
            )}
          </section>
        </>
      )}

      <Button
        variant="outline"
        className="self-start"
        onClick={() => {
          if (tampered) return setPresentation(original)
          const [jwt, ...rest] = original.split("~")
          const [h, p, s] = jwt.split(".")
          const i = Math.floor(p.length / 2)
          const flipped = p.slice(0, i) + (p[i] === "A" ? "B" : "A") + p.slice(i + 1)
          setPresentation([`${h}.${flipped}.${s}`, ...rest].join("~"))
        }}
      >
        <RotateCcw aria-hidden="true" />
        {tampered ? t.restore : t.tamper}
      </Button>
    </div>
  )
}
