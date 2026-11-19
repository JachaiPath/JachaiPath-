"use client"

import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force"
import { useMemo, useState } from "react"
import type { NetworkData, NetworkNode } from "@/lib/api/types"
import { useI18n } from "@/lib/i18n/client"

type SimNode = NetworkNode & SimulationNodeDatum & { r: number }

const FILL: Record<NetworkNode["kind"], string> = {
  agency: "var(--net-agency)",
  ad: "var(--net-ad)",
  phone: "var(--net-phone)",
  template: "var(--net-template)",
}

/** Shape + colour per kind, so identity never rests on colour alone. */
export function NodeShape({ kind, r, x = 0, y = 0 }: { kind: NetworkNode["kind"]; r: number; x?: number; y?: number }) {
  const fill = FILL[kind]
  const ring = { stroke: "var(--card)", strokeWidth: 2 }
  if (kind === "phone") return <path d={`M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`} fill={fill} {...ring} />
  if (kind === "template") return <rect x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} rx={2} fill={fill} {...ring} />
  return <circle cx={x} cy={y} r={r} fill={fill} {...ring} />
}

/**
 * Force-directed layout, computed once (no continuous animation).
 * The graph is a visual (role="img"); keyboard and screen-reader users get the
 * same clusters in the list view, so nodes are pointer-only.
 */
export default function NetworkGraph({ data, onSelect, selected }: { data: NetworkData; onSelect: (id: string) => void; selected: string | null }) {
  const { lang } = useI18n()
  const [hover, setHover] = useState<string | null>(null)

  const layout = useMemo(() => {
    const nodes: SimNode[] = data.nodes.map((n) => ({
      ...n,
      r: n.kind === "agency" ? 7 + Math.min(10, Math.sqrt(n.ads) * 1.6) : n.kind === "ad" ? 5 : 7,
    }))
    const links = data.edges.map((e) => ({ ...e }))
    const sim = forceSimulation(nodes)
      .force("link", forceLink<SimNode, { source: string; target: string }>(links).id((d) => d.id).distance(60).strength(0.5))
      .force("charge", forceManyBody().strength(-150))
      .force("x", forceX(0).strength(0.06))
      .force("y", forceY(0).strength(0.06))
      .force("collide", forceCollide<SimNode>((d) => d.r + 3))
      .stop()
    for (let i = 0; i < 320; i++) sim.tick()
    const xs = nodes.map((n) => n.x ?? 0)
    const ys = nodes.map((n) => n.y ?? 0)
    const pad = 40
    const minX = Math.min(...xs) - pad
    const minY = Math.min(...ys) - pad
    const w = Math.max(...xs) - minX + pad
    const h = Math.max(...ys) - minY + pad
    const byId = new Map(nodes.map((n) => [n.id, n]))
    return { nodes, links: data.edges.map((e) => ({ s: byId.get(e.source)!, t: byId.get(e.target)! })), box: `${minX} ${minY} ${w} ${h}` }
  }, [data])

  const neighbours = useMemo(() => {
    const focus = hover ?? selected
    if (!focus) return null
    const set = new Set([focus])
    for (const e of data.edges) {
      if (e.source === focus) set.add(e.target)
      if (e.target === focus) set.add(e.source)
    }
    return set
  }, [hover, selected, data.edges])

  return (
    <svg viewBox={layout.box} data-graph className="h-[32rem] w-full rounded-lg border bg-card" role="img" aria-label={`${data.nodes.length} / ${data.edges.length}`}>
      <g>
        {layout.links.map((l, i) => (
          <line
            key={i}
            x1={l.s.x}
            y1={l.s.y}
            x2={l.t.x}
            y2={l.t.y}
            stroke="var(--border-strong)"
            strokeWidth={1}
            opacity={neighbours && !(neighbours.has(l.s.id) && neighbours.has(l.t.id)) ? 0.15 : 0.6}
          />
        ))}
      </g>
      {layout.nodes.map((n) => {
        const dim = neighbours && !neighbours.has(n.id)
        const isAgency = n.kind === "agency"
        return (
          <g
            key={n.id}
            opacity={dim ? 0.25 : 1}
            onPointerEnter={() => setHover(n.id)}
            onPointerLeave={() => setHover(null)}
            onClick={() => onSelect(n.id)}
            className="cursor-pointer"
          >
            <title>{n.label[lang]}</title>
            {/* invisible hit area larger than the mark */}
            <circle cx={n.x} cy={n.y} r={Math.max(12, n.r + 6)} fill="transparent" />
            <NodeShape kind={n.kind} r={n.r} x={n.x} y={n.y} />
            {selected === n.id && <circle cx={n.x} cy={n.y} r={n.r + 5} fill="none" stroke="var(--foreground)" strokeWidth={1.5} />}
            {isAgency && (selected === n.id || hover === n.id) && (
              <text x={(n.x ?? 0) + n.r + 4} y={(n.y ?? 0) + 4} fontSize={11} fill="var(--foreground)" paintOrder="stroke" stroke="var(--card)" strokeWidth={3}>
                {n.label[lang]}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
