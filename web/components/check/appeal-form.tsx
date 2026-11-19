"use client"

import { ArrowLeft, Loader2, Search } from "lucide-react"
import Link from "next/link"
import { use, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LiteRadio } from "@/components/ui/lite"
import { Textarea } from "@/components/ui/textarea"
import { api, isApiError, type AppealReason, type AppealStatus } from "@/lib/api"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

const REASONS: AppealReason[] = ["wrong_agency", "wrong_amount", "misread", "other"]

export function AppealForm({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { lang } = useI18n()
  const sec = useSection("check")
  const t = sec.appeal
  const [reason, setReason] = useState<AppealReason>("wrong_agency")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    setBusy(true)
    setError(null)
    try {
      const r = await api.createAppeal({ checkId: id, reason, message })
      setCode(r.referenceCode)
    } catch (e) {
      setError(isApiError(e) && e.code === "rate_limited" ? sec.upload.errors.rateLimited : sec.upload.errors.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Link href={`/${lang}/check/${id}`} className="inline-flex min-h-12 items-center gap-2 self-start text-base text-primary underline underline-offset-4">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {sec.complaint.backToResult}
      </Link>
      <div>
        <h1 className="text-h1">{t.title}</h1>
        <p className="mt-1 text-body-lg text-muted-foreground">{t.lead}</p>
      </div>

      {code ? (
        <section role="status" className="rounded-xl border border-verified-border bg-verified-soft p-5">
          <h2 className="text-h2">{t.doneTitle}</h2>
          <p className="mt-1 text-body-lg">{t.doneBody}</p>
          <p className="mt-4 font-mono text-display tracking-wider">{code}</p>
        </section>
      ) : (
        <form
          className="flex flex-col gap-5 rounded-xl border bg-card p-4 elev-1 md:p-5"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-2 text-body-lg font-semibold">{t.reasonLabel}</legend>
            <div className="grid gap-1">
              {REASONS.map((r) => (
                <div key={r} className="flex items-center gap-3">
                  <LiteRadio name="reason" value={r} id={`reason-${r}`} checked={reason === r} onChange={() => setReason(r)} />
                  <Label htmlFor={`reason-${r}`} className="min-h-12 flex-1 text-body-lg font-normal">
                    {t.reasons[r]}
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor="appeal-msg">{t.messageLabel}</Label>
            <Textarea id="appeal-msg" rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="appeal-hint" />
            <p id="appeal-hint" className="text-sm text-muted-foreground">
              {t.messageHint}
            </p>
          </div>
          <Button size="lg" type="submit" disabled={busy} className="w-full sm:w-auto">
            {busy && <Loader2 aria-hidden="true" className="animate-spin" />}
            {t.submit}
          </Button>
          {error && (
            <p role="alert" className="rounded-lg border border-unverified-border bg-unverified-soft px-4 py-3">
              {error}
            </p>
          )}
        </form>
      )}

      <AppealLookup key={code ?? ""} initial={code ?? ""} />
    </div>
  )
}

function AppealLookup({ initial }: { initial: string }) {
  const t = useSection("check").appeal
  const { t: common } = useI18n()
  const [code, setCode] = useState(initial)
  const [result, setResult] = useState<AppealStatus | null | "missing" | "error">(null)
  const [busy, setBusy] = useState(false)
  return (
    <section aria-labelledby="lookup-title" className="rounded-xl border bg-card p-4 md:p-5">
      <h2 id="lookup-title" className="text-h3">
        {t.statusTitle}
      </h2>
      <form
        className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!code.trim()) return
          setBusy(true)
          try {
            setResult(await api.getAppeal(code.trim()))
          } catch (error) {
            setResult(isApiError(error) && error.code === "not_found" ? "missing" : "error")
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="grid flex-1 gap-2">
          <Label htmlFor="appeal-code">{t.codeLabel}</Label>
          <Input id="appeal-code" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" className="font-mono" />
        </div>
        <Button type="submit" variant="outline" disabled={busy}>
          <Search aria-hidden="true" />
          {t.lookUp}
        </Button>
      </form>
      <div role="status" aria-live="polite">
        {result === "missing" && <p className="mt-3 text-body">{t.notFound}</p>}
        {result === "error" && <p role="alert">{common.states.errorBody}</p>}
        {result && typeof result === "object" && (
          <div className="mt-3 rounded-md bg-surface-2 p-3">
            <p className="text-body font-semibold">{t.status[result.status]}</p>
            {result.decisionNote && (
              <p className="mt-1 text-body">
                {t.officerNote}: {result.decisionNote}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
