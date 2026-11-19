import { CloudOff } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Wordmark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { getDictionary, getLocale } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary()
  return { title: t.offline.pageTitle, robots: { index: false } }
}

/** Served by the service worker when a page isn't cached and there's no network. */
export default async function OfflinePage() {
  const lang = await getLocale()
  const t = await getDictionary(lang)
  return (
    <main id="main" className="container-read flex flex-1 flex-col items-start gap-6 py-10">
      <Wordmark name={t.common.appName} />
      <span className="flex size-14 items-center justify-center rounded-full bg-unverified-soft text-unverified-solid">
        <CloudOff aria-hidden="true" className="size-7" />
      </span>
      <div>
        <h1 className="text-h1">{t.offline.pageTitle}</h1>
        <p className="mt-2 text-body-lg text-muted-foreground">{t.offline.pageBody}</p>
      </div>
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href={`/${lang}`}>{t.offline.retry}</Link>
      </Button>
    </main>
  )
}
