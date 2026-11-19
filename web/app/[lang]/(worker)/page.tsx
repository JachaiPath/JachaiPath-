import { ArrowRight, Camera, EyeOff, HandCoins, ImageOff } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { getDictionary, getLocale } from "@/lib/i18n/server"
import type { Locale } from "@/lib/i18n/config"
import type { Dictionary } from "@/lib/i18n/types"
import { sampleOffers } from "@/lib/samples"

export default async function HomePage() {
  const lang = await getLocale()
  const t = await getDictionary(lang)

  const trust = [
    { icon: HandCoins, ...t.home.trust.free },
    { icon: EyeOff, ...t.home.trust.identity },
    { icon: ImageOff, ...t.home.trust.photo },
  ]

  return (
    <div className="container-app py-8 md:py-14">
      <div className="grid overflow-hidden rounded-2xl border border-primary/20 bg-card md:grid-cols-[1.35fr_1fr]">
        <section aria-labelledby="promise" className="border-t-4 border-primary px-5 py-8 md:px-10 md:py-12">
          <h1 id="promise" className="max-w-[19ch] text-display text-balance">
            {t.home.promise}
          </h1>
          <p className="mt-3 text-body-lg text-muted-foreground">{t.home.sub}</p>
          <Button asChild size="lg" className="mt-7 w-full sm:w-auto sm:min-w-72">
            <Link href={`/${lang}/check`}>
              <Camera aria-hidden="true" className="size-6" />
              {t.home.cta}
            </Link>
          </Button>
          <p className="mt-4">
            <Link
              href={`/${lang}/about`}
              className="inline-flex min-h-12 items-center gap-1.5 text-base font-medium text-primary underline underline-offset-4"
            >
              {t.home.howDecides}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        </section>

        <section aria-labelledby="trust-title" className="border-t bg-primary-soft/60 p-5 md:border-t-0 md:border-l md:p-9">
          <h2 id="trust-title" className="text-h3 text-muted-foreground">
            {t.home.trustTitle}
          </h2>
          <ul className="mt-4 flex flex-col gap-5">
            {trust.map((f) => (
              <li key={f.title} className="flex items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                  <f.icon aria-hidden="true" className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-h3">{f.title}</p>
                  <p className="text-body text-muted-foreground">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="samples-title" className="mt-14 md:mt-20">
        <h2 id="samples-title" className="text-h2">
          {t.home.samplesTitle}
        </h2>
        <p className="mt-1 text-body text-muted-foreground">{t.home.samplesBody}</p>
        <SampleOffers lang={lang} t={t} />
      </section>
    </div>
  )
}

function SampleOffers({ lang, t }: { lang: Locale; t: Dictionary }) {
  const samples = sampleOffers
  return (
    <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
      {samples.map((s) => (
        <li key={s.id}>
          <Link
            href={`/${lang}/check?sample=${s.id}`}
            className="group flex h-full flex-col overflow-hidden rounded-lg border bg-card elev-1 transition-colors hover:border-primary"
          >
            <span className="relative block aspect-[4/5] overflow-hidden border-b bg-surface-2">
              <Image
                src={s.imageUrl}
                alt={s.imageAlt[lang]}
                fill
                sizes="(min-width: 768px) 240px, 50vw"
                className="object-cover object-top"
              />
            </span>
            <span className="flex flex-1 flex-col gap-1 p-3">
              <span className="text-caption text-subtle-foreground">{t.channel[s.channel]}</span>
              <span className="text-body font-semibold">{s.title[lang]}</span>
              <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-semibold text-primary">
                {t.home.trySample}
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
