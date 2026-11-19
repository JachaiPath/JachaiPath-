"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useState } from "react"
import { DataView } from "@/components/data-state/data-view"
import { EmptyState } from "@/components/data-state/states"
import { Skeleton } from "@/components/ui/skeleton"
import { useResource } from "@/hooks/use-resource"
import { api, type NetworkData } from "@/lib/api"
import { localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { LicenceStatusBadge, PeriodPicker } from "./shared"
import { PageHeader } from "./staff-shell"

// d3-force only loads on this screen.
const NetworkGraph = dynamic(() => import("./network-graph"), { ssr: false, loading: () => <Skeleton className="h-[32rem] w-full" /> })
const NodeShapeLazy = dynamic(() => import("./network-graph").then((m) => m.NodeShape), { ssr: false })

function LegendSwatch({ kind }: { kind: "agency" | "ad" | "phone" | "template" }) {
  return (
    <svg viewBox="-9 -9 18 18" className="size-4" aria-hidden="true">
      <NodeShapeLazy kind={kind} r={7} />
    </svg>
  )
}

export function Network() {
  const t = useSection("staff")
  const n = t.network
  const [days, setDays] = useState(84)
  const [view, setView] = useState<"graph" | "list">("graph")
  const [selected, setSelected] = useState<string | null>(null)
  const data = useResource(`network:${days}`, () => api.staff.network(days), { isEmpty: (d) => d.nodes.length === 0 })

  return (
    <>
      <PageHeader title={n.title} lead={n.lead} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <PeriodPicker value={days} onChange={setDays} />
        <div role="group" aria-label={n.graphView} className="inline-flex rounded-md border bg-card p-1">
          {(["graph", "list"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="min-h-9 rounded-sm px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:min-h-12">
              {v === "graph" ? n.graphView : n.listView}
            </button>
          ))}
        </div>
      </div>
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {(["agency", "ad", "phone", "template"] as const).map((k) => (
          <li key={k} className="flex items-center gap-2">
            <LegendSwatch kind={k} />
            {n.legend[k]}
          </li>
        ))}
      </ul>
      <DataView resource={data} skeleton={<Skeleton className="h-[32rem] w-full" />} empty={<EmptyState title={n.empty} />}>
        {(d) =>
          view === "graph" ? (
            <div className="flex flex-col gap-3">
              <NetworkGraph data={d} selected={selected} onSelect={setSelected} />
              <p className="text-caption text-subtle-foreground">{n.graphHint}</p>
              <Selected data={d} id={selected} />
            </div>
          ) : (
            <ClusterList data={d} />
          )
        }
      </DataView>
    </>
  )
}

function Selected({ data, id }: { data: NetworkData; id: string | null }) {
  const t = useSection("staff")
  const { lang } = useI18n()
  const node = useMemo(() => data.nodes.find((x) => x.id === id), [data, id])
  if (!node) return null
  const cluster = data.clusters.find((c) => c.cluster === node.cluster)
  return (
    <div role="status" className="rounded-lg border bg-card p-4 text-sm elev-1">
      <p className="font-semibold">{fill(t.network.selected, { name: node.label[lang] })}</p>
      {node.status && (
        <p className="mt-1 flex items-center gap-2">
          {fill(t.network.statusLabel, { status: "" })} <LicenceStatusBadge status={node.status} />
        </p>
      )}
      {cluster && (
        <p className="mt-1 text-muted-foreground">
          {fill(t.network.cluster, { n: localDigits(cluster.cluster, lang) })} ·{" "}
          {fill(t.network.clusterLine, { ads: localDigits(cluster.ads, lang), phones: localDigits(cluster.phones, lang), templates: localDigits(cluster.templates, lang) })}
        </p>
      )}
      {node.kind === "agency" && (
        <Link href={`/${lang}/officer/agencies?agency=${node.id.split(":")[1]}`} className="mt-2 inline-flex min-h-10 items-center text-primary underline underline-offset-4">
          {t.agencies.detail.title}
        </Link>
      )}
    </div>
  )
}

function ClusterList({ data }: { data: NetworkData }) {
  const t = useSection("staff").network
  const { lang } = useI18n()
  return (
    <ol className="grid gap-3 md:grid-cols-2">
      {data.clusters.map((c) => (
        <li key={c.cluster} className="rounded-lg border bg-card p-4 elev-1">
          <h2 className="text-h3">{fill(t.cluster, { n: localDigits(c.cluster, lang) })}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {fill(t.clusterLine, { ads: localDigits(c.ads, lang), phones: localDigits(c.phones, lang), templates: localDigits(c.templates, lang) })}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {c.agencies.map((a) => (
              <li key={a.en} className="rounded-full border bg-surface-2 px-3 py-1">
                {a[lang]}
              </li>
            ))}
            {c.unnamedAds > 0 && <li className="rounded-full border border-dashed px-3 py-1">{fill(t.unnamed, { n: localDigits(c.unnamedAds, lang) })}</li>}
          </ul>
        </li>
      ))}
    </ol>
  )
}
