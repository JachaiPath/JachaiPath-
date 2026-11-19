"use client"

import { Circle, CircleCheck, CircleHelp, Loader2, TriangleAlert } from "lucide-react"
import type { CheckStep } from "@/lib/api/types"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"

type Visual = "pending" | "running" | "ok" | "warning" | "missing" | "skipped"

export function stepVisual(step: CheckStep, index: number, shown: number): Visual {
  if (index < shown) {
    if (step.status === "skipped") return "skipped"
    return (step.outcome ?? "ok") as Visual
  }
  if (index === shown) return "running"
  return "pending"
}

const ICON = {
  pending: { icon: Circle, cls: "text-border-strong" },
  running: { icon: Loader2, cls: "text-primary animate-spin motion-reduce:animate-none" },
  ok: { icon: CircleCheck, cls: "text-verified-solid" },
  warning: { icon: TriangleAlert, cls: "text-risk-solid" },
  missing: { icon: CircleHelp, cls: "text-unverified-solid" },
  skipped: { icon: CircleHelp, cls: "text-unverified-solid" },
} as const

/** The live list: each step ticks as it finishes. */
export function ProcessingSteps({ steps, shown }: { steps: CheckStep[]; shown: number }) {
  const t = useSection("check")
  return (
    <ol className="flex flex-col gap-1" aria-label={t.steps.title}>
      {steps.map((s, i) => {
        const v = stepVisual(s, i, shown)
        const { icon: Icon, cls } = ICON[v]
        const label = t.steps[s.id]
        const statusText = v === "skipped" ? t.steps.status.skipped : t.steps.status[v]
        return (
          <li
            key={s.id}
            aria-current={v === "running" ? "step" : undefined}
            className={cn(
              "flex min-h-14 items-center gap-4 rounded-lg px-3 py-2 transition-colors duration-200",
              v === "running" && "bg-primary-soft"
            )}
          >
            <Icon aria-hidden="true" className={cn("size-7 shrink-0", cls)} strokeWidth={2.25} />
            <span className={cn("flex-1 text-body-lg", v === "pending" ? "text-muted-foreground" : "font-medium")}>{label}</span>
            <span className={cn("text-sm", v === "pending" ? "text-subtle-foreground" : "text-muted-foreground")}>{statusText}</span>
          </li>
        )
      })}
    </ol>
  )
}
