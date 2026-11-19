"use client"

import { Download, FileText, Flag, Gavel, Loader2, Plus, Share2, Square, Trash2, Volume2 } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { DemoDataBadge } from "@/components/evidence/demo-data-badge"
import { SourceLine } from "@/components/evidence/source-line"
import { Button } from "@/components/ui/button"
import { LiteDialog, useLiteToast } from "@/components/ui/lite"
import { VerdictPanel } from "@/components/verdict/verdict-badge"
import { useSpeech } from "@/hooks/use-speech"
import { api } from "@/lib/api"
import type { CheckStatus, CostCard, EvidenceRecord, ExtractedField, LicenceCard, RouteCard, StepRecord, WordingCard } from "@/lib/api/types"
import { forgetCheck, loadPreview, type Preview } from "@/lib/client-store"
import { formatDateTime, formatNumber, formatTaka, localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { CostEvidence, LicenceEvidence, RouteEvidence, WordingEvidence } from "./evidence-cards"
import { downloadSummary } from "./download-summary"

const FIELD_ORDER = ["agency_name", "licence_number", "country", "job", "salary", "fee_bdt", "visa_type", "contact_channel"] as const
const CHANNELS: Record<string, { bn: string; en: string }> = {
  whatsapp: { bn: "হোয়াটসঅ্যাপ", en: "WhatsApp" },
  imo: { bn: "ইমো", en: "imo" },
  messenger: { bn: "মেসেঞ্জার", en: "Messenger" },
}

function fieldValue(key: string, f: ExtractedField, lang: "bn" | "en"): string {
  if (f.display) return f.display[lang]
  if (key === "fee_bdt") return formatTaka(Number(f.value), lang)
  if (key === "salary") {
    const v = f.value as { amount: number; currency: string | null }
    return `${v.currency ?? ""} ${formatNumber(v.amount, lang)}`.trim()
  }
  if (key === "contact_channel") return CHANNELS[String(f.value)]?.[lang] ?? String(f.value)
  return String(f.value)
}

function speechText(ev: EvidenceRecord, lang: "bn" | "en", label: string, summary: string): string {
  const stop = lang === "bn" ? "।" : "."
  const parts = [label + stop, summary]
  for (const s of ev.signals) parts.push(`${s.title[lang]}${stop} ${s.reason[lang]}`)
  for (const m of ev.missing) parts.push(`${m.title[lang]}${stop} ${m.action[lang]}`)
  return parts.join(" ")
}

export function VerdictView({ status, fromCache }: { status: CheckStatus; fromCache: boolean }) {
  const sec = useSection("check")
  const t = sec.verdict
  const { lang, t: common } = useI18n()
  const router = useRouter()
  const ev = status.evidence as EvidenceRecord
  const state = ev.verdict.state
  const speech = useSpeech(lang)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [noVoice, setNoVoice] = useState(false)
  const toast = useLiteToast()

  useEffect(() => {
    // the preview lives in this phone's storage only
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(loadPreview(status.id))
  }, [status.id])

  const step = <C,>(id: string) => ev.steps.find((s) => s.step === id) as StepRecord<C> | undefined
  const licence = step<LicenceCard>("check_licence")
  const cost = step<CostCard>("check_cost")
  const route = step<RouteCard>("check_route")
  const wording = step<WordingCard>("check_wording")
  const phoneTails = [...(ev.input.text ?? "").matchAll(/\[ফোন\/phone ••(\d\d)\]/g)].map((m) => m[1])

  function listen() {
    if (speech.speaking) return speech.stop()
    const text = speechText(ev, lang, common.verdict[state].label, common.verdict[state].summary)
    void speech.play(`/api/v1/checks/${encodeURIComponent(status.id)}/audio?lang=${lang}`, text).then((ok) => setNoVoice(!ok))
  }

  async function share() {
    const url = window.location.href
    const text = `${common.common.appName}: ${common.verdict[state].label}`
    try {
      if (navigator.share) {
        await navigator.share({ title: common.common.appName, text, url })
        return
      }
      await navigator.clipboard.writeText(url)
      toast(t.actions.copied)
    } catch {
      /* the user closed the share sheet */
    }
  }

  async function removeData() {
    setDeleting(true)
    try {
      await api.deleteCheck(status.id)
    } catch {
      /* already gone or offline: still clear this phone */
    }
    forgetCheck(status.id)
    toast(t.privacy.deleted)
    router.replace(`/${lang}`)
  }

  return (
    <div className="flex flex-col gap-8 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
      <h1 className="sr-only">{t.heading}</h1>
      <VerdictPanel state={state}>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button size="lg" variant={speech.speaking ? "outline" : "default"} className="w-full sm:w-auto" onClick={listen}>
            {speech.speaking ? <Square aria-hidden="true" className="size-5" /> : <Volume2 aria-hidden="true" className="size-6" />}
            {speech.speaking ? t.stop : lang === "bn" ? t.listen : t.listenEn}
          </Button>
          {status.demo && <DemoDataBadge />}
        </div>
        {(noVoice || (speech.ready && !speech.supported && noVoice)) && (
          <p role="status" className="mt-3 text-body">
            {t.noVoice}
          </p>
        )}
        <p className="mt-4 text-sm text-muted-foreground">
          {t.reference}: <span className="font-mono">{status.id}</span> · {t.checkedOn}: {formatDateTime(ev.completedAt, lang)}
        </p>
        {fromCache && <p className="mt-1 text-sm text-muted-foreground">{t.savedOffline}</p>}
      </VerdictPanel>

      {status.appealStatus && (
        <p className="flex items-center gap-2 rounded-lg border bg-card p-4 text-body">
          <Gavel aria-hidden="true" className="size-5 shrink-0 text-primary" />
          {t.appealStatus[status.appealStatus]}
        </p>
      )}

      {ev.signals.length > 0 && (
        <section aria-labelledby="found-title">
          <h2 id="found-title" className="text-h2">
            {t.found}
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {ev.signals.map((s) => (
              <li key={s.code} className="rounded-lg border-l-4 border-risk-solid bg-card p-4 elev-1">
                <p className="text-h3 text-risk">{s.title[lang]}</p>
                <p className="mt-1 text-body-lg">{s.reason[lang]}</p>
                {s.source && <SourceLine source={s.source} rule={s.rule} className="mt-3" />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {ev.missing.length > 0 && (
        <section aria-labelledby="missing-title">
          <h2 id="missing-title" className="text-h2">
            {t.missing}
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {ev.missing.map((m) => (
              <li key={m.code} className="rounded-lg border-l-4 border-unverified-solid bg-card p-4 elev-1">
                <p className="text-h3">{m.title[lang]}</p>
                <p className="mt-2 text-body-lg">
                  <span className="font-semibold">{t.whatToDo}: </span>
                  {m.action[lang]}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="actions-title" className="rounded-xl border bg-card p-5 elev-1">
        <h2 id="actions-title" className="text-h2">
          {t.actions.title}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Button asChild size="lg" variant={state === "high_risk" ? "default" : "outline"} className="w-full">
            <Link href={`/${lang}/check/${status.id}/complaint`}>
              <FileText aria-hidden="true" className="size-5" />
              {t.actions.complaint}
            </Link>
          </Button>
          <Button size="lg" variant="outline" className="w-full" onClick={() => void share()}>
            <Share2 aria-hidden="true" className="size-5" />
            {t.actions.share}
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() =>
              void downloadSummary({
                id: status.id,
                lang,
                state,
                label: common.verdict[state].label,
                summary: common.verdict[state].summary,
                reasons: [...ev.signals.map((s) => s.title[lang]), ...ev.missing.map((m) => m.title[lang])],
                reasonsTitle: sec.download.reasons,
                footer: sec.download.footer,
                date: formatDateTime(ev.completedAt, lang),
                demo: status.demo ? common.common.demoData : null,
                appName: common.common.appName,
              })
            }
          >
            <Download aria-hidden="true" className="size-5" />
            {t.actions.download}
          </Button>
          <Button asChild size="lg" variant="ghost" className="w-full">
            <Link href={`/${lang}/check`}>
              <Plus aria-hidden="true" className="size-5" />
              {t.actions.newCheck}
            </Link>
          </Button>
        </div>
        <p className="mt-4">
          <Link href={`/${lang}/check/${status.id}/appeal`} className="inline-flex min-h-12 items-center gap-2 text-body font-medium text-primary underline underline-offset-4">
            <Flag aria-hidden="true" className="size-4" />
            {t.actions.appeal}
          </Link>
        </p>
      </section>

      <section aria-labelledby="read-title">
        <h2 id="read-title" className="text-h2">
          {t.read}
        </h2>
        <p className="mt-1 text-body text-muted-foreground">{t.readLead}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <figure className="rounded-lg border bg-card p-3 elev-1">
            {preview?.kind === "image" || preview?.kind === "sample" ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview or static sample
              <img src={preview.kind === "image" ? preview.dataUrl : preview.url} alt={t.yourImage} className="max-h-[28rem] w-full rounded-md object-contain" />
            ) : preview?.kind === "text" ? (
              <p className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap text-body">{preview.text}</p>
            ) : preview?.kind === "pdf" ? (
              <p className="flex items-center gap-2 text-body">
                <FileText aria-hidden="true" className="size-6 text-muted-foreground" />
                {preview.name}
              </p>
            ) : (
              <p className="p-4 text-body text-muted-foreground">{t.imageGone}</p>
            )}
            <figcaption className="mt-2 text-caption text-subtle-foreground">
              {preview?.kind === "text" ? t.pastedText : t.yourImage}
            </figcaption>
          </figure>
          <dl className="divide-y rounded-lg border bg-card elev-1">
            {FIELD_ORDER.map((key) => {
              const f = ev.extracted[key]
              const clear = f && f.confidence >= 0.6
              return (
                <div key={key} className="grid grid-cols-[minmax(7rem,2fr)_3fr] items-start gap-3 px-4 py-3">
                  <dt className="text-body text-muted-foreground">{t.fields[key]}</dt>
                  <dd className="min-w-0 text-body">
                    {f ? (
                      <>
                        <span className={key === "licence_number" ? "font-mono font-semibold" : "font-semibold"}>
                          {fieldValue(key, f, lang)}
                        </span>{" "}
                        <span className={clear ? "text-sm text-verified" : "text-sm text-unverified"}>
                          ({clear ? t.clear : t.unclear})
                        </span>
                      </>
                    ) : (
                      <span className="text-subtle-foreground">{t.notFound}</span>
                    )}
                  </dd>
                </div>
              )
            })}
            {phoneTails.length > 0 && (
              <div className="grid grid-cols-[minmax(7rem,2fr)_3fr] gap-3 px-4 py-3">
                <dt className="text-body text-muted-foreground">{lang === "bn" ? "ফোন নম্বর" : "Phone number"}</dt>
                <dd className="text-body font-mono">{phoneTails.map((d) => `••${localDigits(d, lang)}`).join(", ")}</dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      {licence && cost && route && wording && (
        <section aria-labelledby="evidence-title">
          <h2 id="evidence-title" className="text-h2">
            {t.evidence}
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <LicenceEvidence step={licence} />
            <CostEvidence step={cost} />
            <RouteEvidence step={route} />
            <WordingEvidence step={wording} />
          </div>
        </section>
      )}

      <details className="group rounded-lg border bg-card elev-1">
        <summary className="flex min-h-14 cursor-pointer items-center px-5 text-h3 marker:content-none">
          <span className="flex-1">{t.record.title}</span>
          <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="flex flex-col gap-4 border-t px-5 py-4 text-sm">
          <p className="text-muted-foreground">{t.record.lead}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">{t.record.engine}</dt>
            <dd className="font-mono">
              {ev.engine.version} · {ev.engine.extractor}
            </dd>
            <dt className="text-muted-foreground">{t.record.decision}</dt>
            <dd className="font-mono">
              {ev.verdict.decisionTable} / {ev.verdict.rule}
            </dd>
            <dt className="text-muted-foreground">{t.record.ruleVersions}</dt>
            <dd className="font-mono">
              {Object.entries(ev.ruleVersions)
                .map(([k, v]) => `${k} v${v}`)
                .join(", ")}
            </dd>
            <dt className="text-muted-foreground">{t.record.calls}</dt>
            <dd className="font-mono">
              {ev.modelCalls.map((c) => `${c.model}${c.version ? ` ${c.version}` : ""} · ${c.latencyMs} ms · ${c.outcome}`).join("; ")}
            </dd>
          </dl>
          <p>{fill(t.record.redactions, { phones: localDigits(ev.input.redactions.phones, lang), ids: localDigits(ev.input.redactions.ids, lang), passports: localDigits(ev.input.redactions.passports, lang) })}</p>
          {ev.input.text && (
            <div>
              <p className="font-semibold">{t.record.text}</p>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-3 font-sans text-sm">{ev.input.text}</pre>
            </div>
          )}
          {ev.sources.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-semibold">{t.record.sources}</p>
              {ev.sources.map((s) => (
                <SourceLine key={s.id} source={s} />
              ))}
            </div>
          )}
        </div>
      </details>

      <section aria-labelledby="privacy-title" className="rounded-lg border bg-card p-5">
        <h2 id="privacy-title" className="text-h3">
          {t.privacy.title}
        </h2>
        <p className="mt-1 text-body text-muted-foreground">{t.privacy.body}</p>
        <Button variant="outline" className="mt-3" onClick={() => setConfirming(true)}>
          <Trash2 aria-hidden="true" />
          {t.privacy.delete}
        </Button>
      </section>

      <LiteDialog open={confirming} onClose={() => setConfirming(false)} title={t.privacy.confirmTitle}>
        <p className="text-body text-muted-foreground">{t.privacy.confirmBody}</p>
        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setConfirming(false)}>
            {t.privacy.cancel}
          </Button>
          <Button variant="destructive" disabled={deleting} onClick={() => void removeData()}>
            {deleting ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
            {t.privacy.confirm}
          </Button>
        </div>
      </LiteDialog>
    </div>
  )
}
