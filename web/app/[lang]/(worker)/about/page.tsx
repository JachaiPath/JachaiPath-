import { Bot, Database, Gavel, Scale, ShieldAlert } from "lucide-react"
import type { Metadata } from "next"
import type { ReactNode } from "react"
import { VerdictMark } from "@/components/verdict/verdict-mark"
import { VERDICT_STATES } from "@/lib/api/types"
import { localDigits } from "@/lib/format"
import { getDictionary, getLocale, getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("about")
  return { title: t.title, description: t.lead }
}

function Block({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="scroll-mt-24 border-t py-8 first:border-t-0">
      <h2 id={id} className="flex items-center gap-3 text-h2">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">{icon}</span>
        {title}
      </h2>
      <div className="mt-4 flex flex-col gap-4 text-body-lg">{children}</div>
    </section>
  )
}

export default async function AboutPage() {
  const t = await getSection("about")
  const lang = await getLocale()
  const common = await getDictionary(lang)
  const toc = [
    ["how", t.how.title],
    ["data", t.data.title],
    ["limits", t.limits.title],
    ["appeal", t.appeal.title],
    ["sources", t.sources.title],
  ]
  return (
    <div className="container-read py-8 md:py-12">
      <h1 className="text-display">{t.title}</h1>
      <p className="mt-3 text-body-lg text-muted-foreground">{t.lead}</p>
      <nav aria-label={t.toc} className="mt-6 rounded-lg border bg-card p-4">
        <p className="text-sm font-semibold text-muted-foreground">{t.toc}</p>
        <ul className="mt-2 flex flex-col">
          {toc.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="inline-flex min-h-12 items-center text-body text-primary underline underline-offset-4">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-4">
        <Block id="how" icon={<Scale aria-hidden="true" className="size-5" />} title={t.how.title}>
          <ol className="flex flex-col gap-3">
            {t.how.steps.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold tabular">
                  {localDigits(i + 1, lang)}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <p className="flex gap-3 rounded-lg border border-primary/30 bg-primary-soft p-4 text-primary-soft-foreground">
            <Bot aria-hidden="true" className="mt-1 size-5 shrink-0" />
            {t.how.aiNote}
          </p>
          <h3 className="mt-2 text-h3">{t.how.statesTitle}</h3>
          <ul className="flex flex-col gap-3">
            {VERDICT_STATES.map((s) => (
              <li key={s} className="flex items-start gap-3 rounded-lg border bg-card p-4">
                <VerdictMark state={s} />
                <span>
                  <span className="block font-semibold">{common.verdict[s].label}</span>
                  <span className="text-body text-muted-foreground">{t.how.states[s]}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="font-semibold">{t.how.neverAccuse}</p>
        </Block>

        <Block id="data" icon={<Database aria-hidden="true" className="size-5" />} title={t.data.title}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border bg-card p-4">
              <h3 className="text-h3">{t.data.keepTitle}</h3>
              <ul className="mt-2 list-disc pl-5 text-body">
                {t.data.keep.map((x) => (
                  <li key={x} className="mt-1">{x}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <h3 className="text-h3">{t.data.dropTitle}</h3>
              <ul className="mt-2 list-disc pl-5 text-body">
                {t.data.drop.map((x) => (
                  <li key={x} className="mt-1">{x}</li>
                ))}
              </ul>
            </div>
          </div>
          <p>{t.data.delete}</p>
          <p>{t.data.officers}</p>
        </Block>

        <Block id="limits" icon={<ShieldAlert aria-hidden="true" className="size-5" />} title={t.limits.title}>
          <ul className="list-disc pl-6">
            {t.limits.items.map((x) => (
              <li key={x} className="mt-2">{x}</li>
            ))}
          </ul>
        </Block>

        <Block id="appeal" icon={<Gavel aria-hidden="true" className="size-5" />} title={t.appeal.title}>
          <ol className="list-decimal pl-6">
            {t.appeal.steps.map((x) => (
              <li key={x} className="mt-2">{x}</li>
            ))}
          </ol>
        </Block>

        <Block id="sources" icon={<Database aria-hidden="true" className="size-5" />} title={t.sources.title}>
          <p>{t.sources.lead}</p>
          <dl className="divide-y rounded-lg border bg-card">
            {t.sources.items.map(([name, status]) => (
              <div key={name} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                <dt className="font-semibold">{name}</dt>
                <dd className="text-body text-muted-foreground">{status}</dd>
              </div>
            ))}
          </dl>
        </Block>
      </div>
    </div>
  )
}
