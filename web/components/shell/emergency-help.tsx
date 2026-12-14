import { Phone } from "lucide-react"
import { localDigits } from "@/lib/format"
import { HELPLINES } from "@/lib/helplines"
import { getDictionary, getLocale } from "@/lib/i18n/server"
import { cn } from "@/lib/utils"

/**
 * Emergency help with tel: links. Phones: a bar fixed just above the bottom tabs.
 * Larger screens: `variant="inline"`, shown in the footer.
 */
export async function EmergencyHelp({ variant = "bar" }: { variant?: "bar" | "inline" }) {
  const lang = await getLocale()
  const t = await getDictionary(lang)
  const lines = HELPLINES.map((h) => (
    <a
      key={h.key}
      href={`tel:${h.tel}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-risk-border bg-card px-3 font-semibold text-foreground underline-offset-4 hover:underline"
      aria-label={`${t.help.hotline} ${localDigits(h.tel, lang)}${h.verified ? "" : ` (${t.help.unverified})`}`}
    >
      <Phone aria-hidden="true" className="size-4 text-risk" />
      <span className="tabular">{localDigits(h.tel, lang)}</span>
    </a>
  ))
  const unverified = HELPLINES.some((h) => !h.verified)

  if (variant === "inline") {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="font-semibold text-foreground">
          {t.help.label}: {t.help.hotline}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {lines}
          {unverified && <span className="text-unverified">({t.help.unverified})</span>}
        </div>
      </div>
    )
  }

  return (
    <aside
      aria-label={t.help.label}
      className={cn(
        "no-print fixed inset-x-0 z-30 border-t border-risk-border bg-risk-soft md:hidden",
        "bottom-[calc(4rem+env(safe-area-inset-bottom))]"
      )}
    >
      <div className="mx-auto flex max-w-xl items-center gap-x-3 gap-y-1 px-4 py-1.5 text-sm">
        <span className="min-w-0 flex-1 leading-tight">
          <span className="font-semibold text-foreground">{t.help.label}</span>
          {unverified && <span className="block text-xs text-unverified">{t.help.unverified}</span>}
        </span>
        {lines}
      </div>
    </aside>
  )
}
