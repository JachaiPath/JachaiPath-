import type { VerdictState } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { verdictMeta } from "./verdict-meta"

/** Server-safe icon-only mark for a verdict state (always used next to its label). */
export function VerdictMark({ state, className }: { state: VerdictState; className?: string }) {
  const m = verdictMeta[state]
  const Icon = m.icon
  return (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", m.soft, m.solid, className)}>
      <Icon aria-hidden="true" className="size-6" strokeWidth={2.25} />
    </span>
  )
}
