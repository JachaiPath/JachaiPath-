"use client"

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { DataView } from "@/components/data-state/data-view"
import { EmptyState } from "@/components/data-state/states"
import { DemoDataBadge } from "@/components/evidence/demo-data-badge"
import { SourceLine } from "@/components/evidence/source-line"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { VerdictBadge } from "@/components/verdict/verdict-badge"
import { useResource } from "@/hooks/use-resource"
import { api, type AgencyQuery, type AgencyRow } from "@/lib/api"
import { formatDateShort, formatNumber, formatPercent, formatTaka, localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { EvidenceSheet, LicenceStatusBadge, useSignalLabel } from "./shared"
import { PageHeader } from "./staff-shell"

const DIVISIONS = ["Dhaka", "Chattogram", "Sylhet", "Mymensingh", "Rajshahi", "Khulna", "Rangpur", "Barishal"]
const STATUSES = ["active", "suspended", "cancelled", "expired"] as const
type SortKey = "name" | "checks" | "highRisk" | "highRiskShare" | "avgOverchargeBdt" | "lastSeen"

function NativeSelect({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-sm">
        {label}
      </Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-10 rounded-md border border-input bg-card px-3 text-sm pointer-coarse:min-h-12"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  )
}

export function Agencies() {
  const t = useSection("staff")
  const a = t.agencies
  const { lang } = useI18n()
  const label = useSignalLabel()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const selected = params.get("agency")
  const [qInput, setQInput] = useState("")
  const [q, setQ] = useState<AgencyQuery>({ q: "", status: "", division: "", sort: "highRisk", dir: "desc", page: 1, pageSize: 20 })
  const key = JSON.stringify(q)
  const data = useResource(`agencies:${key}`, () => api.staff.agencies(q), { isEmpty: (p) => p.total === 0 })
  const [evidenceId, setEvidenceId] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setQ((s) => (s.q === qInput ? s : { ...s, q: qInput, page: 1 })), 300)
    return () => clearTimeout(id)
  }, [qInput])

  const open = (id: string | null) => {
    const sp = new URLSearchParams(params.toString())
    if (id) sp.set("agency", id)
    else sp.delete("agency")
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false })
  }

  const sortBy = (k: SortKey) =>
    setQ((s) => ({ ...s, sort: k, dir: s.sort === k && s.dir === "desc" ? "asc" : "desc", page: 1 }))

  const cols: { key: SortKey | null; label: string; num?: boolean }[] = [
    { key: "name", label: a.cols.agency },
    { key: null, label: a.cols.status },
    { key: null, label: a.cols.district },
    { key: "checks", label: a.cols.checks, num: true },
    { key: "highRisk", label: a.cols.highRisk, num: true },
    { key: "highRiskShare", label: a.cols.share, num: true },
    { key: "avgOverchargeBdt", label: a.cols.avgOver, num: true },
    { key: "lastSeen", label: a.cols.lastSeen },
    { key: null, label: a.cols.signal },
  ]

  return (
    <>
      <PageHeader title={a.title} lead={a.lead} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="grid min-w-56 flex-1 gap-1.5 sm:max-w-sm">
          <Label htmlFor="ag-search" className="text-sm">
            {t.common.search}
          </Label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="ag-search" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder={a.searchPlaceholder} className="min-h-10 pl-9 text-sm pointer-coarse:min-h-12" />
          </div>
        </div>
        <NativeSelect
          id="ag-status"
          label={a.status}
          value={q.status ?? ""}
          onChange={(v) => setQ((s) => ({ ...s, status: v, page: 1 }))}
          options={[["", t.common.all], ...STATUSES.map((s) => [s, t.status[s]] as [string, string])]}
        />
        <NativeSelect
          id="ag-division"
          label={a.division}
          value={q.division ?? ""}
          onChange={(v) => setQ((s) => ({ ...s, division: v, page: 1 }))}
          options={[["", t.common.all], ...DIVISIONS.map((d) => [d, d] as [string, string])]}
        />
      </div>

      <DataView
        resource={data}
        skeleton={<Skeleton className="h-96 w-full" />}
        empty={
          <EmptyState
            title={a.empty}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQInput("")
                  setQ((s) => ({ ...s, q: "", status: "", division: "", page: 1 }))
                }}
              >
                {a.clear}
              </Button>
            }
          />
        }
      >
        {(page) => {
          const pages = Math.max(1, Math.ceil(page.total / page.pageSize))
          return (
            <>
              <p className="mb-2 text-sm text-muted-foreground" role="status">
                {fill(t.common.results, { n: localDigits(page.total, lang) })}
              </p>
              <div className="relative overflow-x-auto rounded-lg border bg-card elev-1">
                <table className="w-full min-w-[56rem] text-left text-sm">
                  <thead className="bg-surface-2 text-muted-foreground">
                    <tr>
                      {cols.map((c) => {
                        const active = c.key && q.sort === c.key
                        const Icon = active ? (q.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown
                        return (
                          <th
                            key={c.label}
                            scope="col"
                            aria-sort={active ? (q.dir === "asc" ? "ascending" : "descending") : undefined}
                            className={c.num ? "px-3 py-2 text-right font-medium" : "px-3 py-2 font-medium"}
                          >
                            {c.key ? (
                              <button
                                type="button"
                                onClick={() => sortBy(c.key!)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-sm hover:text-foreground pointer-coarse:min-h-12"
                                aria-label={fill(a.sortBy, { col: c.label })}
                              >
                                {c.label}
                                <Icon aria-hidden="true" className="size-3.5" />
                              </button>
                            ) : (
                              c.label
                            )}
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody className="tabular">
                    {page.items.map((r: AgencyRow) => (
                      <tr key={r.agencyId} className="border-t hover:bg-muted/50">
                        <td className="px-3 py-2">
                          <button type="button" onClick={() => open(r.agencyId)} className="min-h-9 text-left font-medium text-primary underline-offset-4 hover:underline pointer-coarse:min-h-12">
                            {r.name[lang]}
                          </button>
                          <span className="block font-mono text-caption text-subtle-foreground">{r.licenceNumber}</span>
                        </td>
                        <td className="px-3 py-2">
                          <LicenceStatusBadge status={r.licenceStatus} />
                        </td>
                        <td className="px-3 py-2">{r.district[lang]}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(r.checks, lang)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatNumber(r.highRisk, lang)}</td>
                        <td className="px-3 py-2 text-right">{formatPercent(r.highRiskShare, lang)}</td>
                        <td className="px-3 py-2 text-right">{r.avgOverchargeBdt != null ? formatTaka(r.avgOverchargeBdt, lang) : "—"}</td>
                        <td className="px-3 py-2">{r.lastSeen ? formatDateShort(r.lastSeen, lang) : "—"}</td>
                        <td className="px-3 py-2">{label(r.topSignal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav aria-label={fill(t.common.pageOf, { p: localDigits(page.page, lang), n: localDigits(pages, lang) })} className="mt-3 flex items-center justify-end gap-2">
                <Button variant="outline" size="icon-sm" aria-label={t.common.prev} disabled={page.page <= 1} onClick={() => setQ((s) => ({ ...s, page: (s.page ?? 1) - 1 }))}>
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <span className="text-sm">{fill(t.common.pageOf, { p: localDigits(page.page, lang), n: localDigits(pages, lang) })}</span>
                <Button variant="outline" size="icon-sm" aria-label={t.common.next} disabled={page.page >= pages} onClick={() => setQ((s) => ({ ...s, page: (s.page ?? 1) + 1 }))}>
                  <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            </>
          )
        }}
      </DataView>

      <Sheet open={!!selected} onOpenChange={(o) => !o && open(null)}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl" closeLabel={t.common.close}>
          {selected && <AgencyDetailBody id={selected} onEvidence={setEvidenceId} onAgency={open} />}
        </SheetContent>
      </Sheet>
      <EvidenceSheet checkId={evidenceId} onClose={() => setEvidenceId(null)} />
    </>
  )
}

function AgencyDetailBody({ id, onEvidence, onAgency }: { id: string; onEvidence: (id: string) => void; onAgency: (id: string) => void }) {
  const t = useSection("staff")
  const d = t.agencies.detail
  const { lang } = useI18n()
  const label = useSignalLabel()
  const detail = useResource(`agency:${id}`, () => api.staff.agency(id))
  return (
    <DataView resource={detail} skeleton={<Skeleton className="m-5 h-96" />}>
      {(x) => (
        <>
          <SheetHeader className="border-b p-5">
            <SheetTitle className="text-h2">{x.name[lang]}</SheetTitle>
            <SheetDescription>
              {x.district[lang]}, {x.division[lang]}
            </SheetDescription>
            {x.demo && <DemoDataBadge />}
          </SheetHeader>
          <div className="flex flex-col gap-6 p-5">
            <section>
              <h3 className="text-h3">{d.licence}</h3>
              {x.licence ? (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{x.licence.number}</span>
                    <LicenceStatusBadge status={x.licence.status} />
                  </p>
                  <SourceLine source={x.licence.source} rule={{ table: "licence_snapshot", ruleId: x.agencyId, rowVersion: x.licence.rowVersion }} />
                </div>
              ) : (
                <p className="mt-2 text-body">{d.noLicence}</p>
              )}
            </section>
            <section>
              <h3 className="text-h3">{d.stats}</h3>
              <dl className="mt-2 grid grid-cols-2 gap-3 tabular">
                <div className="rounded-md bg-surface-2 p-3">
                  <dt className="text-sm text-muted-foreground">{t.agencies.cols.checks}</dt>
                  <dd className="text-h3">{formatNumber(x.stats.checks, lang)}</dd>
                </div>
                <div className="rounded-md bg-surface-2 p-3">
                  <dt className="text-sm text-muted-foreground">{t.agencies.cols.highRisk}</dt>
                  <dd className="text-h3">{formatNumber(x.stats.highRisk, lang)}</dd>
                </div>
                <div className="rounded-md bg-surface-2 p-3">
                  <dt className="text-sm text-muted-foreground">{t.agencies.cols.avgOver}</dt>
                  <dd className="text-h3">{x.stats.avgOverchargeBdt != null ? formatTaka(x.stats.avgOverchargeBdt, lang) : "—"}</dd>
                </div>
                <div className="rounded-md bg-surface-2 p-3">
                  <dt className="text-sm text-muted-foreground">{d.maxOver}</dt>
                  <dd className="text-h3">{x.stats.maxOverchargeBdt != null ? formatTaka(x.stats.maxOverchargeBdt, lang) : "—"}</dd>
                </div>
              </dl>
            </section>
            {x.signals.length > 0 && (
              <section>
                <h3 className="text-h3">{d.signals}</h3>
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {x.signals.map((s) => (
                    <li key={s.code} className="flex justify-between gap-3 border-b py-1.5">
                      <span>{label(s.code)}</span>
                      <strong className="tabular">{formatNumber(s.count, lang)}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h3 className="text-h3">{d.linked}</h3>
              {x.linkedAgencies.length ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {x.linkedAgencies.map((l) => (
                    <li key={l.agencyId}>
                      <button type="button" onClick={() => onAgency(l.agencyId)} className="flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-sm hover:bg-muted">
                        <span className="text-primary underline underline-offset-4">{l.name?.[lang] ?? l.agencyId}</span>
                        <span className="text-muted-foreground">{fill(d.sharedAds, { n: localDigits(l.sharedAds, lang) })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">{d.noLinked}</p>
              )}
            </section>
            <section>
              <h3 className="text-h3">{d.recent}</h3>
              <ul className="mt-2 flex flex-col divide-y">
                {x.recentChecks.map((c) => (
                  <li key={c.checkId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <VerdictBadge state={c.verdict} size="sm" />
                    <span className="text-muted-foreground">{formatDateShort(c.createdAt, lang)}</span>
                    <span>{label(c.topSignal)}</span>
                    {c.seeded && <span className="text-caption text-subtle-foreground">({d.seeded})</span>}
                    <Button variant="link" size="sm" className="ml-auto" onClick={() => onEvidence(c.checkId)}>
                      {d.evidence}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </DataView>
  )
}
