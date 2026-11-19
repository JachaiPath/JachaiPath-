"use client"

import { BadgeCheck, CircleDashed, ExternalLink } from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/lib/i18n/client"
import { formatDate, localDigits } from "@/lib/format"
import type { RuleRef, SourceRef } from "@/lib/api/types"
import { DemoDataBadge } from "./demo-data-badge"

/**
 * Footer for every evidence card: source, data date, verified flag, the rule
 * that decided it, and the demo label. Unverified sources are shown as such.
 */
export function SourceLine({
  source,
  rule,
  className,
}: {
  source: SourceRef
  rule?: RuleRef
  className?: string
}) {
  const { t, lang } = useI18n()
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-subtle-foreground",
        className
      )}
    >
      <span>
        <span className="font-medium text-muted-foreground">{t.source.source}:</span>{" "}
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-primary underline underline-offset-2"
          >
            {source.name[lang]}
            <ExternalLink aria-hidden="true" className="ml-1 inline size-3.5 align-[-2px]" />
          </a>
        ) : (
          <>
            {source.name[lang]}{" "}
            <span className="whitespace-nowrap">({t.source.noLink})</span>
          </>
        )}
      </span>
      <span>
        <span className="font-medium text-muted-foreground">{t.source.dataDate}:</span>{" "}
        <time dateTime={source.sourceDate}>{formatDate(source.sourceDate, lang)}</time>
      </span>
      {source.verified ? (
        <span className="inline-flex items-center gap-1 text-verified">
          <BadgeCheck aria-hidden="true" className="size-4" />
          {t.source.verified}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 font-medium text-unverified">
          <CircleDashed aria-hidden="true" className="size-4" />
          {t.source.unverified}
        </span>
      )}
      {rule && (
        <span className="font-mono text-[0.8125rem]">
          {t.source.rule} {rule.ruleId}
          {rule.rowVersion != null && (
            <>
              {" "}· {t.source.version} {localDigits(rule.rowVersion, lang)}
            </>
          )}
        </span>
      )}
      {source.demo && <DemoDataBadge />}
    </div>
  )
}
