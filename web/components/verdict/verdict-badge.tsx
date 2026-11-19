"use client"

import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"
import type { VerdictState } from "@/lib/api/types"
import { verdictMeta } from "./verdict-meta"

/** Icon + label + colour, always together. */
export function VerdictBadge({
  state,
  size = "md",
  className,
}: {
  state: VerdictState
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const { t } = useI18n()
  const m = verdictMeta[state]
  const Icon = m.icon
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-full border font-semibold",
        m.soft,
        m.border,
        m.text,
        size === "sm" && "min-h-7 gap-1.5 px-2.5 py-0.5 text-xs",
        size === "md" && "min-h-9 gap-2 px-3 py-1 text-sm",
        size === "lg" && "min-h-12 gap-2.5 px-4 py-1.5 text-body-lg",
        className
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "shrink-0",
          m.solid,
          size === "sm" && "size-4",
          size === "md" && "size-5",
          size === "lg" && "size-6"
        )}
        strokeWidth={2.25}
      />
      <span>{t.verdict[state].label}</span>
    </span>
  )
}

/** Large banner used at the top of a verdict. */
export function VerdictPanel({
  state,
  summary,
  className,
  children,
}: {
  state: VerdictState
  summary?: string
  className?: string
  children?: React.ReactNode
}) {
  const { t } = useI18n()
  const m = verdictMeta[state]
  const Icon = m.icon
  return (
    <section
      aria-labelledby={`verdict-${state}-title`}
      className={cn("rounded-xl border-2 p-5 md:p-6", m.soft, m.border, className)}
    >
      <div className="flex items-start gap-4">
        <span
          className={cn(
            "flex size-14 shrink-0 items-center justify-center rounded-full bg-card",
            m.solid
          )}
        >
          <Icon aria-hidden="true" className="size-8" strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`verdict-${state}-title`} className={cn("text-h1", m.text)}>
            {t.verdict[state].label}
          </h2>
          <p className="mt-1 text-body-lg text-foreground">
            {summary ?? t.verdict[state].summary}
          </p>
        </div>
      </div>
      {children}
    </section>
  )
}
