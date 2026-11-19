"use client"

import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, CircleHelp, Download, Minus, TriangleAlert } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { DataView } from "@/components/data-state/data-view"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useResource } from "@/hooks/use-resource"
import { api, type Kpis, type PeriodStats, type VerdictState } from "@/lib/api"
import { formatNumber, formatPercent, formatTaka, localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"
import { LicenceStatusBadge, PeriodPicker, useSignalLabel } from "./shared"
import { PageHeader } from "./staff-shell"
import { useStaff } from "./staff-context"

// Recharts only loads on this screen.
const TrendChart = dynamic(() => import("./trend-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> })

const STATE_META: Record<VerdictState, { icon: typeof CircleCheck; fill: string; ink: string }> = {
  verified: { icon: CircleCheck, fill: "bg-verified-solid", ink: "text-on-verified" },
  could_not_verify: { icon: CircleHelp, fill: "bg-unverified-solid", ink: "text-on-unverified" },
  high_risk: { icon: TriangleAlert, fill: "bg-risk-solid", ink: "text-on-risk" },
}
const STATES: VerdictState[] = ["verified", "could_not_verify", "high_risk"]

function Card({ title, lead, children, className }: { title: string; lead?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border bg-card p-5 elev-1", className)}>
      <h2 className="text-h3">{title}</h2>
      {lead && <p className="mt-1 text-sm text-muted-foreground">{lead}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function StatTile({ label, value, delta, note }: { label: string; value: string; delta?: { text: string; dir: "up" | "down" | "flat"; good: boolean | null }; note?: string }) {
  const Icon = delta?.dir === "up" ? ArrowUpRight : delta?.dir === "down" ? ArrowDownRight : Minus
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-4 elev-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-h1 font-semibold">{value}</p>
      {delta && (
        <p className={cn("flex items-start gap-1 text-sm", delta.good === null ? "text-muted-foreground" : delta.good ? "text-verified" : "text-risk")}>
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {delta.text}
        </p>
      )}
      {note && <p className="text-caption text-subtle-foreground">{note}</p>}
    </div>
  )
}

function KpiRow({ k, days }: { k: Kpis; days: number }) {
  const hasPrev = k.previous.checks > 0
  const t = useSection("staff").dashboard
  const { lang } = useI18n()
  const c = k.current
  const p = k.previous
  const dir = (a: number | null, b: number | null) => (a == null || b == null || a === b ? "flat" : a > b ? "up" : "down") as "up" | "down" | "flat"
  const n = localDigits(days, lang)
  const pct = (v: number | null) => (v == null ? "—" : formatPercent(v, lang, 0))
  const secs = (ms: number | null) => (ms == null ? "—" : fill(t.seconds, { n: formatNumber(ms / 1000, lang, { maximumFractionDigits: 1 }) }))
  const taka = (v: number | null) => (v == null ? "—" : formatTaka(v, lang))
  const badIfUp = (d: "up" | "down" | "flat") => (d === "flat" ? null : d === "down")
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t.kpi.checks}
        value={formatNumber(c.checks, lang)}
        delta={hasPrev ? { text: fill(t.vsPrev, { n, value: formatNumber(p.checks, lang) }), dir: dir(c.checks, p.checks), good: null } : undefined}
      />
      <StatTile
        label={t.kpi.highRiskShare}
        value={pct(c.highRiskShare)}
        delta={hasPrev ? { text: fill(t.vsPrev, { n, value: pct(p.highRiskShare) }), dir: dir(c.highRiskShare, p.highRiskShare), good: badIfUp(dir(c.highRiskShare, p.highRiskShare)) } : undefined}
      />
      <StatTile
        label={t.kpi.avgOvercharge}
        value={taka(c.avgOverchargeBdt)}
        delta={hasPrev ? { text: fill(t.vsPrev, { n, value: taka(p.avgOverchargeBdt) }), dir: dir(c.avgOverchargeBdt, p.avgOverchargeBdt), good: badIfUp(dir(c.avgOverchargeBdt, p.avgOverchargeBdt)) } : undefined}
        note={fill(t.overBasis, { n: localDigits(c.overchargeBasis, lang) })}
      />
      <StatTile
        label={t.kpi.medianTime}
        value={secs(c.medianTimeToVerdictMs)}
        delta={hasPrev ? { text: fill(t.vsPrev, { n, value: secs(p.medianTimeToVerdictMs) }), dir: dir(c.medianTimeToVerdictMs, p.medianTimeToVerdictMs), good: badIfUp(dir(c.medianTimeToVerdictMs, p.medianTimeToVerdictMs)) } : undefined}
      />
    </div>
  )
}

function Legend() {
  const common = useI18n().t
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {STATES.map((s) => {
        const M = STATE_META[s]
        return (
          <li key={s} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("size-3 rounded-sm", M.fill)} />
            <M.icon aria-hidden="true" className="size-4 text-muted-foreground" />
            {common.verdict[s].label}
          </li>
        )
      })}
    </ul>
  )
}

/** Tall segmented bar: one whole split into the three verdicts. */
function MixBar({ stats }: { stats: PeriodStats }) {
  const common = useI18n().t
  const { lang } = useI18n()
  const total = STATES.reduce((a, s) => a + stats.verdictMix[s], 0)
  if (!total) return <p className="text-body text-muted-foreground">—</p>
  const label = STATES.map((s) => `${common.verdict[s].label}: ${stats.verdictMix[s]} (${Math.round((stats.verdictMix[s] / total) * 100)}%)`).join("; ")
  return (
    <div className="flex flex-col gap-3">
      <div role="img" aria-label={label} className="flex h-7 w-full gap-0.5">
        {STATES.filter((s) => stats.verdictMix[s] > 0).map((s) => {
          const share = stats.verdictMix[s] / total
          const M = STATE_META[s]
          return (
            <div key={s} title={`${common.verdict[s].label}: ${formatPercent(share, lang)}`} className={cn("flex h-full items-center rounded-[4px] px-2 text-xs font-semibold", M.fill, M.ink)} style={{ width: `${share * 100}%` }}>
              {share >= 0.12 ? formatPercent(share, lang) : ""}
            </div>
          )
        })}
      </div>
      <Legend />
    </div>
  )
}

export function Dashboard() {
  const t = useSection("staff")
  const d = t.dashboard
  const common = useI18n().t
  const { lang } = useI18n()
  const { can } = useStaff()
  const label = useSignalLabel()
  const [days, setDays] = useState(84)
  const kpis = useResource(`kpis:${days}`, () => api.staff.kpis(days))
  const trend = useResource("trend:12", () => api.staff.trend(12))
  const districts = useResource(`districts:${days}`, () => api.staff.districts(days))
  const top = useResource(`top:${days}`, () => api.staff.agencies({ sort: "highRisk", pageSize: 5 }), { isEmpty: (x) => x.items.length === 0 })

  return (
    <>
      <PageHeader
        title={d.title}
        lead={d.lead}
        actions={
          can("exports", "export") && (
            <Button asChild variant="outline" size="sm">
              <a href={api.staff.exportUrl(days)} download>
                <Download aria-hidden="true" />
                {d.export}
              </a>
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <PeriodPicker value={days} onChange={setDays} />
      </div>

      <DataView resource={kpis} skeleton={<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32" />)}</div>}>
        {(k) => <KpiRow k={k} days={days} />}
      </DataView>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title={d.trendTitle} lead={d.trendLead} className="xl:col-span-2">
          <DataView resource={trend} skeleton={<Skeleton className="h-72 w-full" />}>
            {(rows) => (
              <div className="flex flex-col gap-4">
                <Legend />
                <TrendChart
                  data={rows}
                  labels={{ verified: common.verdict.verified.label, couldNotVerify: common.verdict.could_not_verify.label, highRisk: common.verdict.high_risk.label, total: d.checks, week: d.week }}
                />
                <details className="text-sm">
                  <summary className="inline-flex min-h-10 cursor-pointer items-center text-primary underline underline-offset-4">{lang === "bn" ? "টেবিল হিসেবে দেখুন" : "Show as a table"}</summary>
                  <div className="relative mt-2 overflow-x-auto">
                    <table className="w-full text-left tabular">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="py-1 pr-3 font-medium">{d.week}</th>
                          <th className="py-1 pr-3 font-medium">{common.verdict.verified.label}</th>
                          <th className="py-1 pr-3 font-medium">{common.verdict.could_not_verify.label}</th>
                          <th className="py-1 pr-3 font-medium">{common.verdict.high_risk.label}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.weekStart} className="border-t">
                            <td className="py-1 pr-3">{r.weekStart}</td>
                            <td className="py-1 pr-3">{formatNumber(r.verified, lang)}</td>
                            <td className="py-1 pr-3">{formatNumber(r.couldNotVerify, lang)}</td>
                            <td className="py-1 pr-3">{formatNumber(r.highRisk, lang)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            )}
          </DataView>
        </Card>
        <Card title={d.mixTitle}>
          <DataView resource={kpis} skeleton={<Skeleton className="h-16 w-full" />}>
            {(k) => <MixBar stats={k.current} />}
          </DataView>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title={d.districtsTitle} lead={d.districtsLead}>
          <DataView resource={districts} skeleton={<Skeleton className="h-64 w-full" />}>
            {(r) => {
              const rows = r.districts.slice(0, 10)
              const max = Math.max(1, ...rows.map((x) => x.highRisk))
              return (
                <ol className="flex flex-col gap-3">
                  {rows.map((x) => (
                    <li key={x.district.en} className="grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{x.district[lang]}</span>
                        <span className="block text-caption text-subtle-foreground">{x.division[lang]}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-4 rounded-r-[4px] bg-primary" style={{ width: `calc((100% - 7rem) * ${x.highRisk / max})`, minWidth: x.highRisk ? 4 : 0 }} />
                        <span className="shrink-0 text-sm tabular">
                          <strong>{formatNumber(x.highRisk, lang)}</strong> {d.highRisk} / {formatNumber(x.checks, lang)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              )
            }}
          </DataView>
        </Card>
        <Card title={d.topTitle}>
          <DataView resource={top} skeleton={<Skeleton className="h-64 w-full" />}>
            {(page) => (
              <div className="flex flex-col gap-2">
                <ul className="divide-y">
                  {page.items.map((a) => (
                    <li key={a.agencyId}>
                      <Link href={`/${lang}/officer/agencies?agency=${a.agencyId}`} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2 hover:bg-muted/60">
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{a.name[lang]}</span>
                          <span className="block text-caption text-subtle-foreground">
                            <span className="font-mono">{a.licenceNumber}</span> · {label(a.topSignal)}
                          </span>
                        </span>
                        <LicenceStatusBadge status={a.licenceStatus} />
                        <span className="text-sm tabular">
                          <strong>{formatNumber(a.highRisk, lang)}</strong> / {formatNumber(a.checks, lang)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href={`/${lang}/officer/agencies`} className="inline-flex min-h-12 items-center gap-1 self-start text-sm font-medium text-primary underline underline-offset-4">
                  {d.seeAll}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            )}
          </DataView>
        </Card>
      </div>
      {can("exports", "export") && <p className="mt-6 text-caption text-subtle-foreground">{d.exportNote}</p>}
    </>
  )
}
