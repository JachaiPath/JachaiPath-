"use client"

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts"
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent"
import type { TrendWeek } from "@/lib/api/types"
import { formatNumber } from "@/lib/format"
import { useI18n } from "@/lib/i18n/client"

/*
 * Weekly checks stacked by verdict. The colours are status colours because
 * they mean the verdict state; the legend (outside this file) pairs each with
 * its icon and label. 2px surface gap between segments, bars <= 24px.
 */
const SERIES = [
  { key: "verified", color: "var(--verified-solid)" },
  { key: "couldNotVerify", color: "var(--unverified-solid)" },
  { key: "highRisk", color: "var(--risk-solid)" },
] as const

function shortWeek(iso: string, lang: "bn" | "en") {
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso))
}

export default function TrendChart({ data, labels }: { data: TrendWeek[]; labels: Record<(typeof SERIES)[number]["key"], string> & { total: string; week: string } }) {
  const { lang } = useI18n()
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

  function TooltipBox({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
    if (!active || !payload?.length) return null
    const row = payload[0].payload as TrendWeek
    return (
      <div className="rounded-md border bg-popover p-3 text-sm elev-3">
        <p className="mb-1 text-muted-foreground">
          {labels.week} {shortWeek(String(label), lang)}
        </p>
        {[...SERIES].reverse().map((s) => (
          <p key={s.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
            <strong className="tabular">{formatNumber(row[s.key], lang)}</strong>
            <span className="text-muted-foreground">{labels[s.key]}</span>
          </p>
        ))}
        <p className="mt-1 border-t pt-1">
          <strong className="tabular">{formatNumber(row.total, lang)}</strong> <span className="text-muted-foreground">{labels.total}</span>
        </p>
      </div>
    )
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
          <XAxis
            dataKey="weekStart"
            tickFormatter={(v: string) => shortWeek(v, lang)}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            allowDecimals={false}
            tickFormatter={(v: number) => formatNumber(v, lang)}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip content={TooltipBox} cursor={{ fill: "var(--surface-2)" }} />
          {SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="v"
              fill={s.color}
              stroke="var(--card)"
              strokeWidth={2}
              maxBarSize={24}
              radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0}
              isAnimationActive={!reduced}
              animationDuration={360}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
