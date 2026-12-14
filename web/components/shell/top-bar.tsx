"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Wordmark } from "@/components/brand/logo"
import { useI18n } from "@/lib/i18n/client"
import { clsx as cn } from "clsx"
import { LangToggleView } from "./lang-toggle"
import { isNavActive, navHref, workerNav } from "./nav-items"
import { ThemeToggle } from "./theme-toggle"

/** Reads the URL; render inside <Suspense> with <TopBarView pathname={null} /> as fallback. */
export function TopBar() {
  return <TopBarView pathname={usePathname()} />
}

export function TopBarView({ pathname }: { pathname: string | null }) {
  const { lang, t } = useI18n()

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="container-app flex min-h-16 items-center gap-3">
        <Link
          href={navHref(lang, "")}
          className="-ml-1 rounded-md px-1 py-2"
          aria-label={`${t.common.appName}, ${t.common.home}`}
        >
          <Wordmark name={t.common.appName} />
        </Link>

        <nav aria-label={t.nav.label} className="ml-6 hidden md:block">
          <ul className="flex items-center gap-1">
            {workerNav.map((item) => {
              const active = pathname ? isNavActive(pathname, lang, item.path) : false
              return (
                <li key={item.key}>
                  <Link
                    href={navHref(lang, item.path)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-12 items-center gap-2 rounded-md px-3 text-base font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                      active && "bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft hover:text-primary-soft-foreground"
                    )}
                  >
                    <item.icon aria-hidden="true" className="size-5" />
                    {t.nav[item.key]}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <LangToggleView pathname={pathname} />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
