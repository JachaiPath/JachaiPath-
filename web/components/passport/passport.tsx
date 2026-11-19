"use client"

import { Copy, ExternalLink, IdCard, Loader2, Trash2 } from "lucide-react"
import qrcode from "qrcode-generator"
import { useEffect, useMemo, useState } from "react"
import { DemoDataBadge } from "@/components/evidence/demo-data-badge"
import { Button } from "@/components/ui/button"
import { LiteCheckbox, useLiteToast } from "@/components/ui/lite"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { api, isDemoMode, type DemoCredential } from "@/lib/api"
import { formatDate } from "@/lib/format"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { present } from "@/lib/sdjwt"

const STORE = "jp:credential"
const FIELD_ORDER = ["holderName", "trade", "level", "assessedOn", "testCentre", "result"] as const
type FieldKey = (typeof FIELD_ORDER)[number]

function valueText(v: unknown, lang: "bn" | "en"): string {
  if (v && typeof v === "object" && "bn" in v) return (v as { bn: string; en: string })[lang]
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v, lang)
  return String(v)
}

/** QR code drawn as one SVG path (no innerHTML). */
function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, "L")
    qr.addData(text, "Byte")
    qr.make()
    const n = qr.getModuleCount()
    let d = ""
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2},${r + 2}h1v1h-1z`
    return { path: d, size: n + 4 }
  }, [text])
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="aspect-square w-full max-w-[22rem] rounded-md bg-white">
      <path d={path} fill="#000" />
    </svg>
  )
}

export function PassportWallet() {
  const t = useSection("passport")
  const { lang, t: common } = useI18n()
  const [cred, setCred] = useState<DemoCredential | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [shared, setShared] = useState<Set<FieldKey>>(new Set(["trade", "level", "result", "assessedOn"]))
  const [origin, setOrigin] = useState("")
  const toast = useLiteToast()

  useEffect(() => {
    // the credential lives only in this phone's storage
    try {
      const raw = localStorage.getItem(STORE)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCred(raw ? (JSON.parse(raw) as DemoCredential) : null)
    } catch {
      setCred(null)
    }
    setOrigin(window.location.origin)
  }, [])

  async function getOne() {
    setBusy(true)
    setError(false)
    try {
      const c = await api.issueDemoCredential()
      try {
        localStorage.setItem(STORE, JSON.stringify(c))
      } catch {}
      setCred(c)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  if (cred === undefined) return <Skeleton className="h-80 w-full rounded-xl" />

  if (!cred) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5 elev-1">
        <IdCard aria-hidden="true" className="size-10 text-muted-foreground" />
        <p className="text-body-lg">{t.empty}</p>
        {isDemoMode && <Button size="lg" onClick={() => void getOne()} disabled={busy}>
          {busy && <Loader2 aria-hidden="true" className="animate-spin" />}
          {busy ? t.getting : t.get}
        </Button>}
        {error && <p role="alert" className="text-body text-unverified">{common.states.errorTitle}</p>}
        <p className="text-caption text-subtle-foreground">{t.demoNote}</p>
      </div>
    )
  }

  const byName = Object.fromEntries(cred.disclosures.map((d) => [d.name, d]))
  const chosen = FIELD_ORDER.filter((k) => shared.has(k) && byName[k]).map((k) => byName[k].disclosure)
  const link = `${origin}/${lang}/verify#vc=${present(cred.jwt, chosen)}`

  return (
    <div className="flex flex-col gap-6">
      <article className="overflow-hidden rounded-xl border bg-card elev-2">
        <header className="flex flex-wrap items-center gap-3 bg-primary px-5 py-4 text-primary-foreground">
          <IdCard aria-hidden="true" className="size-7" />
          <h2 className="flex-1 text-h3">{byName.trade ? valueText(byName.trade.value, lang) : t.title}</h2>
          <DemoDataBadge className="border-transparent" />
        </header>
        <dl className="grid gap-x-4 gap-y-3 p-5 sm:grid-cols-2">
          {FIELD_ORDER.map((k) =>
            byName[k] ? (
              <div key={k}>
                <dt className="text-sm text-muted-foreground">{t.fields[k]}</dt>
                <dd className="text-body-lg font-semibold">{valueText(byName[k].value, lang)}</dd>
              </div>
            ) : null
          )}
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted-foreground">{t.issuer}</dt>
            <dd className="text-body">
              {cred.issuer.name[lang]} <span className="font-mono text-sm text-subtle-foreground">({cred.issuer.id})</span>
            </dd>
          </div>
        </dl>
      </article>

      <section aria-labelledby="share-title" className="rounded-xl border bg-card p-5 elev-1">
        <h2 id="share-title" className="text-h2">
          {t.shareTitle}
        </h2>
        <p className="mt-1 text-body text-muted-foreground">{t.shareLead}</p>
        <ul className="mt-4 grid gap-1 sm:grid-cols-2">
          {FIELD_ORDER.map((k) => (
            <li key={k} className="flex items-center gap-3">
              <LiteCheckbox
                id={`share-${k}`}
                checked={shared.has(k)}
                onChange={(e) => {
                  const v = e.target.checked
                  setShared((s) => {
                    const n = new Set(s)
                    if (v) n.add(k)
                    else n.delete(k)
                    return n
                  })
                }}
              />
              <Label htmlFor={`share-${k}`} className="min-h-12 flex-1 text-body-lg font-normal">
                {t.fields[k]}
              </Label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="qr-title" className="flex flex-col items-center gap-4 rounded-xl border bg-card p-5 text-center elev-1">
        <h2 id="qr-title" className="text-h2">
          {t.qrTitle}
        </h2>
        {chosen.length === 0 ? (
          <p className="text-body text-unverified">{t.pickOne}</p>
        ) : (
          <>
            <QrCode text={link} label={t.qrTitle} />
            <p className="text-body text-muted-foreground">{t.qrHelp}</p>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
              <Button asChild size="lg">
                <a href={link} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" />
                  {t.openVerify}
                </a>
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link)
                    toast(t.copied)
                  } catch {}
                }}
              >
                <Copy aria-hidden="true" />
                {t.copyLink}
              </Button>
            </div>
          </>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <p className="text-caption text-subtle-foreground">{t.storedOnPhone}</p>
        <p className="text-caption text-subtle-foreground">{t.demoNote}</p>
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => {
            try {
              localStorage.removeItem(STORE)
            } catch {}
            setCred(null)
          }}
        >
          <Trash2 aria-hidden="true" />
          {t.remove}
        </Button>
      </div>
    </div>
  )
}
