"use client"

import { Info } from "lucide-react"
import { DataView } from "@/components/data-state/data-view"
import { SourceLine } from "@/components/evidence/source-line"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { VerdictBadge } from "@/components/verdict/verdict-badge"
import { useResource } from "@/hooks/use-resource"
import { api, type LicenceStatus } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

export function useSignalLabel() {
  const t = useSection("staff")
  return (code: string | null | undefined) => {
    if (!code) return "—"
    if (code.startsWith("route:") || code === "visit_visa") return code === "visit_visa" ? t.signals.visit_visa : t.signals.route
    return (t.signals as Record<string, string>)[code] ?? code
  }
}

const STATUS_VARIANT: Record<LicenceStatus, "verified" | "risk" | "unverified" | "neutral"> = {
  active: "verified",
  suspended: "risk",
  cancelled: "risk",
  expired: "unverified",
  unknown: "neutral",
}

/** Licence status: colour + text, never colour alone. */
export function LicenceStatusBadge({ status }: { status: LicenceStatus }) {
  const t = useSection("staff").status
  return <Badge variant={STATUS_VARIANT[status]}>{t[status]}</Badge>
}

/** Drawer with one check's evidence record. Opening it is written to the audit log by the API. */
export function EvidenceSheet({ checkId, onClose }: { checkId: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!checkId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl" closeLabel={useI18n().t.common.close}>
        {checkId && <EvidenceBody checkId={checkId} />}
      </SheetContent>
    </Sheet>
  )
}

function EvidenceBody({ checkId }: { checkId: string }) {
  const t = useSection("staff").evidence
  const { lang } = useI18n()
  const label = useSignalLabel()
  const ev = useResource(`evidence:${checkId}`, () => api.staff.evidence(checkId))
  return (
    <>
      <SheetHeader className="border-b p-5">
        <SheetTitle className="text-h2">{t.title}</SheetTitle>
        <SheetDescription className="font-mono text-sm">{checkId}</SheetDescription>
      </SheetHeader>
      <div className="p-5">
        <DataView resource={ev} skeleton={<Skeleton className="h-72 w-full" />}>
          {(d) => {
            const r = d.record
            return (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-2">
                  <VerdictBadge state={d.verdict} />
                  <span className="text-sm text-muted-foreground">{formatDateTime(d.createdAt, lang)}</span>
                </div>
                {d.seeded && (
                  <p className="flex gap-2 rounded-md bg-surface-2 p-3 text-sm">
                    <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    {t.demoHistory}
                  </p>
                )}
                {r.signals?.length > 0 && (
                  <section>
                    <h3 className="text-h3">{t.signals}</h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {r.signals.map((s) => (
                        <li key={s.code} className="rounded-md border-l-4 border-risk-solid bg-card p-3 elev-1">
                          <p className="font-semibold">{s.title?.[lang] ?? label(s.code)}</p>
                          {s.reason && <p className="text-sm">{s.reason[lang]}</p>}
                          {s.source && <SourceLine source={s.source} rule={s.rule} className="mt-2" />}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {r.missing?.length > 0 && (
                  <section>
                    <h3 className="text-h3">{t.missing}</h3>
                    <ul className="mt-2 list-disc pl-5 text-sm">
                      {r.missing.map((m) => (
                        <li key={m.code}>{m.title[lang]}</li>
                      ))}
                    </ul>
                  </section>
                )}
                {r.ruleVersions && (
                  <section>
                    <h3 className="text-h3">{t.rules}</h3>
                    <p className="mt-1 font-mono text-sm">
                      {Object.entries(r.ruleVersions)
                        .map(([k, v]) => `${k} v${v}`)
                        .join(", ")}{" "}
                      · {r.verdict?.decisionTable}/{r.verdict?.rule}
                    </p>
                  </section>
                )}
                {r.input?.text && (
                  <section>
                    <h3 className="text-h3">{t.text}</h3>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-3 font-sans text-sm">{r.input.text}</pre>
                  </section>
                )}
                {r.sources?.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h3 className="text-h3">{t.sources}</h3>
                    {r.sources.map((s) => (
                      <SourceLine key={s.id} source={s} />
                    ))}
                  </section>
                )}
                <p className="text-caption text-subtle-foreground">{t.viewedLogged}</p>
              </div>
            )
          }}
        </DataView>
      </div>
    </>
  )
}

/** One row of filter controls above the content they scope. */
export function PeriodPicker({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  const t = useSection("staff").common
  const { lang } = useI18n()
  const options = [28, 84, 180]
  return (
    <div role="group" aria-label={t.period.replace("{n}", "")} className="inline-flex rounded-md border bg-card p-1">
      {options.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={value === d}
          onClick={() => onChange(d)}
          className="min-h-9 rounded-sm px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:min-h-12"
        >
          {t.period.replace("{n}", lang === "bn" ? String(d).replace(/[0-9]/g, (x) => "০১২৩৪৫৬৭৮৯"[+x]) : String(d))}
        </button>
      ))}
    </div>
  )
}
