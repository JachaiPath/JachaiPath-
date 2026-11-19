import { MapPinOff } from "lucide-react"
import Link from "next/link"
import { Wordmark } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { getDictionary, getLocale } from "@/lib/i18n/server"

export default async function NotFound() {
  const lang = await getLocale()
  const t = await getDictionary(lang)
  return (
    <main id="main" className="container-read flex flex-1 flex-col items-start gap-6 py-10">
      <Link href={`/${lang}`} aria-label={`${t.common.appName}, ${t.common.home}`} className="rounded-md">
        <Wordmark name={t.common.appName} />
      </Link>
      <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
        <MapPinOff aria-hidden="true" className="size-7" />
      </span>
      <div>
        <h1 className="text-h1">{t.notFound.title}</h1>
        <p className="mt-2 text-body-lg text-muted-foreground">{t.notFound.body}</p>
      </div>
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href={`/${lang}`}>{t.notFound.home}</Link>
      </Button>
    </main>
  )
}
