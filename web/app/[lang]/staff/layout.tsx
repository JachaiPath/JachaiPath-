import Link from "next/link"
import { Wordmark } from "@/components/brand/logo"
import { LangToggle } from "@/components/shell/lang-toggle"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { SectionProvider } from "@/lib/i18n/section-client"
import { getDictionary, getLocale, getSection } from "@/lib/i18n/server"

export default async function StaffAuthLayout({ children }: LayoutProps<"/[lang]/staff">) {
  const lang = await getLocale()
  const [dict, common] = await Promise.all([getSection("staff"), getDictionary(lang)])
  return (
    <SectionProvider name="staff" dict={dict}>
      <header className="border-b bg-card">
        <div className="container-read flex min-h-16 items-center gap-3">
          <Link href={`/${lang}`} className="rounded-md py-2" aria-label={`${common.common.appName}, ${common.common.home}`}>
            <Wordmark name={common.common.appName} />
          </Link>
          <div className="ml-auto flex items-center gap-1.5">
            <LangToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="container-read flex-1 py-8 md:py-12">
        {children}
      </main>
    </SectionProvider>
  )
}
