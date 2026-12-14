import Link from "next/link"
import { LogoMark } from "@/components/brand/logo"
import { getDictionary, getLocale } from "@/lib/i18n/server"
import { EmergencyHelp } from "./emergency-help"

export async function Footer() {
  const lang = await getLocale()
  const t = await getDictionary(lang)
  const links = [
    { href: `/${lang}/history`, label: t.footer.history },
    { href: `/${lang}/about`, label: t.home.howDecides },
    { href: `/${lang}/officer`, label: t.footer.forOfficers },
    { href: `/${lang}/design`, label: t.footer.designSystem },
  ]
  return (
    <footer className="no-print mt-16 border-t bg-card pb-40 md:pb-0">
      <div className="container-app flex flex-col gap-6 py-8 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-md items-start gap-3">
          <LogoMark className="size-7" />
          <div className="text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">{t.footer.free}</p>
            <p className="mt-1">{t.footer.notGovernment}</p>
            <p className="mt-1">{t.common.demoDataLong}</p>
            <div className="mt-4 hidden md:block">
              <EmergencyHelp variant="inline" />
            </div>
          </div>
        </div>
        <ul className="flex flex-col gap-1 md:items-end">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="inline-flex min-h-12 items-center text-base text-primary underline underline-offset-4 md:min-h-10"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  )
}
