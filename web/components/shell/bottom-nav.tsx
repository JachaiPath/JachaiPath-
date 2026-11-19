"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useI18n } from "@/lib/i18n/client"
import { clsx as cn } from "clsx"
import { isNavActive, navHref, workerNav } from "./nav-items"

/** Phone navigation: four icon + label tabs, each at least 64px tall. */
/** Reads the URL; render inside <Suspense> with <BottomNavView pathname={null} /> as fallback. */
export function BottomNav() {
  return <BottomNavView pathname={usePathname()} />
}

export function BottomNavView({ pathname }: { pathname: string | null }) {
  const { lang, t } = useI18n()

  return (
    <nav
      aria-label={t.nav.label}
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {workerNav.map((item) => {
          const active = pathname ? isNavActive(pathname, lang, item.path) : false
          return (
            <li key={item.key} className="flex">
              <Link
                href={navHref(lang, item.path)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 py-2 text-center text-xs font-medium text-muted-foreground",
                  active && "font-semibold text-primary"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-transparent",
                    active && "bg-primary"
                  )}
                />
                <span
                  className={cn(
                    "flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200",
                    active && "bg-primary-soft"
                  )}
                >
                  <item.icon aria-hidden="true" className="size-6" strokeWidth={active ? 2.25 : 2} />
                </span>
                <span className="leading-tight">{t.nav[item.key]}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
