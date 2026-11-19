import { CircleCheck, CircleHelp, TriangleAlert, type LucideIcon } from "lucide-react"
import type { VerdictState } from "@/lib/api/types"

/**
 * One place that maps a verdict state to its icon and colour classes.
 * Each state has a different icon *shape* (circle-check, circle-question,
 * triangle) so colour is never the only signal.
 */
export const verdictMeta: Record<
  VerdictState,
  {
    icon: LucideIcon
    text: string
    solid: string
    soft: string
    border: string
    badge: "verified" | "unverified" | "risk"
  }
> = {
  verified: {
    icon: CircleCheck,
    text: "text-verified",
    solid: "text-verified-solid",
    soft: "bg-verified-soft",
    border: "border-verified-border",
    badge: "verified",
  },
  could_not_verify: {
    icon: CircleHelp,
    text: "text-unverified",
    solid: "text-unverified-solid",
    soft: "bg-unverified-soft",
    border: "border-unverified-border",
    badge: "unverified",
  },
  high_risk: {
    icon: TriangleAlert,
    text: "text-risk",
    solid: "text-risk-solid",
    soft: "bg-risk-soft",
    border: "border-risk-border",
    badge: "risk",
  },
}
