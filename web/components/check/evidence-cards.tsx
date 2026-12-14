"use client"

import { CircleCheck, CircleHelp, Landmark, MapPinned, MessageSquareWarning, Receipt, TriangleAlert, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { SourceLine } from "@/components/evidence/source-line"
import { Badge } from "@/components/ui/badge"
import type { CostCard, LicenceCard, RouteCard, SourceRef, StepOutcome, StepRecord, WordingCard } from "@/lib/api/types"
import { formatNumber, formatTaka, localDigits } from "@/lib/format"
import { barShare, costGap } from "@/lib/cost"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"

const OUTCOME: Record<StepOutcome, { icon: LucideIcon; variant: "verified" | "risk" | "unverified" }> = {
  ok: { icon: CircleCheck, variant: "verified" },
  warning: { icon: TriangleAlert, variant: "risk" },
  missing: { icon: CircleHelp, variant: "unverified" },
}

export function OutcomeChip({ outcome }: { outcome: StepOutcome }) {
  const t = useSection("check")
  const o = OUTCOME[outcome]
  return (
    <Badge variant={o.variant}>
      <o.icon aria-hidden="true" />
      {t.steps.status[outcome]}
    </Badge>
  )
}

function EvidenceCard({
  icon: Icon,
  title,
  outcome,
  children,
  sources,
  rule,
}: {
  icon: LucideIcon
  title: string
  outcome: StepOutcome
  children: ReactNode
  sources: SourceRef[]
  rule?: StepRecord["rules"][number]
}) {
  return (
    <article className="flex flex-col rounded-lg border bg-card elev-1">
      <header className="flex flex-wrap items-center gap-3 px-5 pt-5">
        <span className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <h3 className="min-w-48 flex-1 text-h3">{title}</h3>
        <OutcomeChip outcome={outcome} />
      </header>
      <div className="flex-1 px-5 py-4">{children}</div>
      {sources.length > 0 && (
        <footer className="flex flex-col gap-2 rounded-b-lg border-t bg-surface-2/60 px-5 py-3">
          {sources.map((s, i) => (
            <SourceLine key={s.id} source={s} rule={i === 0 ? rule : undefined} />
          ))}
        </footer>
      )}
    </article>
  )
}

/** Two bars on one baseline with values at the bar ends (no colour-only meaning). */
function CompareBars({
  rows,
  label,
}: {
  rows: { name: string; value: number; display: string; tone: "risk" | "primary" | "neutral" }[]
  label: string
}) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  const share = (v: number) => barShare(v, max)
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-3">
      {rows.map((r) => (
        <div key={r.name} className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{r.name}</span>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "h-5 min-w-1 rounded-r-[4px] transition-[width] duration-500 ease-standard",
                r.tone === "risk" && "bg-risk-solid",
                r.tone === "primary" && "bg-primary",
                r.tone === "neutral" && "bg-border-strong"
              )}
              style={{ width: `calc((100% - 9rem) * ${share(r.value)})` }}
            />
            <span className="shrink-0 text-body font-semibold tabular">{r.display}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

export function LicenceEvidence({ step }: { step: StepRecord<LicenceCard> }) {
  const sec = useSection("check").verdict
  const t = sec.licence
  const { lang } = useI18n()
  const c = step.card
  return (
    <EvidenceCard icon={Landmark} title={t.title} outcome={step.outcome} sources={step.sources} rule={step.rules[0]}>
      {c.match ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body">
          <dt className="text-muted-foreground">{t.inList}</dt>
          <dd className="font-semibold">{c.match.name[lang]}</dd>
          <dt className="text-muted-foreground">{sec.fields.licence_number}</dt>
          <dd className="font-mono">{c.match.licenceNumber}</dd>
          <dt className="text-muted-foreground">{t.status}</dt>
          <dd className={cn("font-semibold", c.match.status === "active" ? "text-verified" : "text-risk")}>
            {c.match.statusLabel[lang]}
          </dd>
          <dt className="text-muted-foreground">{t.district}</dt>
          <dd>{c.match.district[lang]}</dd>
        </dl>
      ) : (
        <p className="text-body">{c.foundLicence ? t.notInList : t.none}</p>
      )}
      {c.method && (
        <p className="mt-3 text-sm text-muted-foreground">{c.method === "licence_number" ? t.byNumber : t.byName}</p>
      )}
      {step.notes.map((n) => (
        <p key={n.code} className="mt-3 rounded-md bg-surface-2 p-3 text-sm">
          {n.reason[lang]}
        </p>
      ))}
    </EvidenceCard>
  )
}

export function CostEvidence({ step }: { step: StepRecord<CostCard> }) {
  const t = useSection("check").verdict.cost
  const { lang } = useI18n()
  const c = step.card
  const over = c.overchargeBdt != null && c.overchargeBdt > 0
  const sources = [...step.sources]
  if (c.ceilingSource && !sources.some((s) => s.id === c.ceilingSource!.id)) sources.unshift(c.ceilingSource)
  const months = (n: number) => fill(t.months, { n: formatNumber(n, lang, { maximumFractionDigits: 1 }) })

  return (
    <EvidenceCard icon={Receipt} title={t.title} outcome={step.outcome} sources={sources} rule={step.rules[0]}>
      {c.feeBdt == null ? (
        <p className="text-body">{t.noFee}</p>
      ) : (
        <>
          <CompareBars
            label={`${t.asked} ${formatTaka(c.feeBdt, lang)}; ${t.limit} ${c.ceilingBdt != null ? formatTaka(c.ceilingBdt, lang) : t.noLimit}`}
            rows={[
              { name: t.asked, value: c.feeBdt, display: formatTaka(c.feeBdt, lang), tone: over ? "risk" : "primary" },
              ...(c.ceilingBdt != null
                ? [{ name: `${t.limit} (${c.countryName?.[lang] ?? ""})`, value: c.ceilingBdt, display: formatTaka(c.ceilingBdt, lang), tone: "neutral" as const }]
                : []),
            ]}
          />
          {c.ceilingBdt == null ? (
            <p className="mt-3 text-body text-muted-foreground">
              {t.noLimit}
              {c.countryName ? ` (${c.countryName[lang]})` : ""}
            </p>
          ) : (
            <p className={cn("mt-3 text-body font-semibold", over ? "text-risk" : "text-foreground")}>
              {over
                ? fill(t.over, { amount: formatTaka(c.overchargeBdt!, lang), multiple: formatNumber(c.multiple ?? 0, lang, { maximumFractionDigits: 1 }) })
                : (() => {
                    // Under the limit: say by how much (the over/under decision itself is the rules').
                    const gap = costGap(c.feeBdt, c.ceilingBdt)
                    return gap && gap.differenceBdt < 0 ? `${t.within} · ${fill(t.under, { amount: formatTaka(-gap.differenceBdt, lang) })}` : t.within
                  })()}
            </p>
          )}
        </>
      )}

      <div className="mt-5 border-t pt-4">
        <h4 className="text-body font-semibold">{t.wagesTitle}</h4>
        {c.monthsToRecoverFee != null ? (
          <div className="mt-3">
            <CompareBars
              label={t.wagesTitle}
              rows={[
                { name: t.wagesThis, value: c.monthsToRecoverFee, display: months(c.monthsToRecoverFee), tone: over ? "risk" : "primary" },
                ...(c.monthsToRecoverCeiling != null
                  ? [{ name: t.wagesLegal, value: c.monthsToRecoverCeiling, display: months(c.monthsToRecoverCeiling), tone: "neutral" as const }]
                  : []),
              ]}
            />
            {c.salary && c.salaryBdt != null && (
              <p className="mt-3 text-sm text-muted-foreground">
                {fill(t.salaryLine, {
                  salary: `${c.salary.currency ?? ""} ${formatNumber(c.salary.amount, lang)}`,
                  bdt: formatTaka(c.salaryBdt, lang),
                })}
              </p>
            )}
            {c.exchangeRate && (
              <p className="text-sm text-muted-foreground">
                {fill(t.rateNote, { currency: c.exchangeRate.currency, rate: formatNumber(c.exchangeRate.bdtPerUnit, lang) })}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-body text-muted-foreground">{t.noSalary}</p>
        )}
      </div>
    </EvidenceCard>
  )
}

export function RouteEvidence({ step }: { step: StepRecord<RouteCard> }) {
  const t = useSection("check").verdict.route
  const { lang } = useI18n()
  const c = step.card
  return (
    <EvidenceCard icon={MapPinned} title={t.title} outcome={step.outcome} sources={step.sources} rule={step.rules[0]}>
      {c.hits.length === 0 ? (
        <p className="text-body">{fill(t.none, { n: localDigits(c.rulesChecked, lang) })}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {step.signals.map((s) => (
            <li key={s.code} className="rounded-md border border-risk-border bg-risk-soft/50 p-3">
              <p className="font-semibold text-risk">{s.title[lang]}</p>
              <p className="mt-1 text-body">{s.reason[lang]}</p>
              {s.matched && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {fill(t.matched, { words: s.matched.map((w) => `“${w}”`).join(", ") })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </EvidenceCard>
  )
}

export function WordingEvidence({ step }: { step: StepRecord<WordingCard> }) {
  const t = useSection("check").verdict.wording
  const { lang } = useI18n()
  const c = step.card
  return (
    <EvidenceCard icon={MessageSquareWarning} title={t.title} outcome={step.outcome} sources={step.sources.slice(0, 1)} rule={step.rules[0]}>
      <p className="text-body font-semibold">{t[c.band]}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {fill(t.score, { score: localDigits(c.score, lang), high: localDigits(c.thresholds.high, lang) })}
      </p>
      {c.phrases.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {c.phrases.map((p) => (
            <li key={p} className="rounded-full border bg-surface-2 px-3 py-1 text-sm">
              “{p}”
            </li>
          ))}
        </ul>
      )}
      {c.groups.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground">
          {c.groups.map((g) => (
            <li key={g.ruleId}>· {g.title[lang]}</li>
          ))}
        </ul>
      )}
    </EvidenceCard>
  )
}
