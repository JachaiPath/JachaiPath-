"use client"

import { Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { DataView } from "@/components/data-state/data-view"
import { EmptyState } from "@/components/data-state/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import { Textarea } from "@/components/ui/textarea"
import { VerdictBadge } from "@/components/verdict/verdict-badge"
import { useResource } from "@/hooks/use-resource"
import { api, type StaffAppeal } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { EvidenceSheet, useSignalLabel } from "./shared"
import { useStaff } from "./staff-context"
import { PageHeader } from "./staff-shell"

const TABS = ["open", "upheld", "overturned"] as const

export function Appeals() {
  const t = useSection("staff").appeals
  const [tab, setTab] = useState<(typeof TABS)[number]>("open")
  const [version, setVersion] = useState(0)
  const [evidence, setEvidence] = useState<string | null>(null)
  const list = useResource(`appeals:${tab}:${version}`, () => api.staff.appeals(tab), { isEmpty: (x) => x.length === 0 })

  return (
    <>
      <PageHeader title={t.title} lead={t.lead} />
      <div role="group" aria-label={t.title} className="mb-4 inline-flex flex-wrap rounded-md border bg-card p-1">
        {TABS.map((s) => (
          <button key={s} type="button" aria-pressed={tab === s} onClick={() => setTab(s)} className="min-h-9 rounded-sm px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:min-h-12">
            {t.tabs[s]}
          </button>
        ))}
      </div>
      <DataView resource={list} skeleton={<Skeleton className="h-64 w-full" />} empty={<EmptyState title={t.empty} />}>
        {(items) => (
          <ul className="flex flex-col gap-4">
            {items.map((a) => (
              <AppealCard key={a.id} appeal={a} onEvidence={setEvidence} onDecided={() => setVersion((v) => v + 1)} />
            ))}
          </ul>
        )}
      </DataView>
      <EvidenceSheet checkId={evidence} onClose={() => setEvidence(null)} />
      <Toaster position="top-center" />
    </>
  )
}

function AppealCard({ appeal: a, onEvidence, onDecided }: { appeal: StaffAppeal; onEvidence: (id: string) => void; onDecided: () => void }) {
  const t = useSection("staff").appeals
  const common = useSection("staff").common
  const { lang } = useI18n()
  const { can } = useStaff()
  const label = useSignalLabel()
  const [decision, setDecision] = useState<"upheld" | "overturned">("upheld")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <li className="rounded-lg border bg-card p-5 elev-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono font-semibold">{a.referenceCode}</span>
        {a.demo && <Badge variant="neutral">{common.demo}</Badge>}
        <span className="text-sm text-muted-foreground">
          {t.received}: {formatDateTime(a.createdAt, lang)}
        </span>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted-foreground">{t.reason}</dt>
        <dd>{t.reasons[a.reason]}</dd>
        <dt className="text-muted-foreground">{t.message}</dt>
        <dd className="whitespace-pre-wrap">{a.message || t.noMessage}</dd>
        {a.check && (
          <>
            <dt className="text-muted-foreground">{t.result}</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <VerdictBadge state={a.check.verdict} size="sm" />
              {a.check.agency && <span>{a.check.agency[lang]}</span>}
              <span className="text-muted-foreground">· {label(a.check.topSignal)}</span>
            </dd>
          </>
        )}
      </dl>
      {a.checkId && (
        <Button variant="link" size="sm" className="mt-2" onClick={() => onEvidence(a.checkId!)}>
          {t.viewEvidence}
        </Button>
      )}

      {a.status !== "open" ? (
        <p className="mt-3 rounded-md bg-surface-2 p-3 text-sm">
          <strong>{t.tabs[a.status]}</strong> · {fill(t.decidedBy, { who: a.decidedBy ?? "" })}
          {a.decisionNote && <span className="mt-1 block">{a.decisionNote}</span>}
        </p>
      ) : can("appeals", "approve") ? (
        <form
          className="mt-4 flex flex-col gap-3 border-t pt-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              await api.staff.decideAppeal(a.id, decision, note)
              toast.success(t.decided)
              onDecided()
            } catch {
              toast.error(common.failed)
            } finally {
              setBusy(false)
            }
          }}
        >
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{t.decide}</legend>
            <RadioGroup value={decision} onValueChange={(v) => setDecision(v as typeof decision)} className="gap-1 sm:flex sm:gap-6">
              {(["upheld", "overturned"] as const).map((d) => (
                <div key={d} className="flex items-center gap-3">
                  <RadioGroupItem value={d} id={`d-${a.id}-${d}`} />
                  <Label htmlFor={`d-${a.id}-${d}`} className="min-h-12 font-normal">
                    {d === "upheld" ? t.uphold : t.overturn}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor={`n-${a.id}`} className="text-sm">
              {t.noteLabel}
            </Label>
            <Textarea id={`n-${a.id}`} rows={2} required minLength={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button type="submit" size="sm" disabled={busy || note.trim().length < 3} className="self-start">
            {busy && <Loader2 aria-hidden="true" className="animate-spin" />}
            {t.confirm}
          </Button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{t.readOnly}</p>
      )}
    </li>
  )
}
