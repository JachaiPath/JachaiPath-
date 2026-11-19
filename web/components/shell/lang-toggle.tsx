"use client"

import { Languages } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useI18n } from "@/lib/i18n/client"
import { LOCALE_COOKIE, otherLocale, switchLocalePath } from "@/lib/i18n/config"
import { clsx as cn } from "clsx"

/**
 * Shows the *other* language in its own script ("English" on Bangla pages,
 * "বাংলা" on English pages), the convention people recognise fastest.
 * Remembers the choice in a cookie so "/" opens in that language next time.
 */
export function LangToggle({ className }: { className?: string }) {
  return <LangToggleView pathname={usePathname()} className={className} />
}

/** Pure version: the caller supplies the pathname (null = not known yet). */
export function LangToggleView({ pathname, className }: { pathname: string | null; className?: string }) {
  const { lang, t } = useI18n()
  const router = useRouter()
  const to = otherLocale(lang)
  const href = switchLocalePath(pathname ?? `/${lang}`, to)

  return (
    <Link
      href={href}
      hrefLang={to}
      onClick={(e) => {
        e.preventDefault()
        document.cookie = `${LOCALE_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax`
        router.replace(switchLocalePath(window.location.pathname, to) + window.location.search + window.location.hash, { scroll: false })
      }}
      className={cn(
        "inline-flex min-h-12 items-center gap-2 rounded-md border border-border-strong bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted",
        className
      )}
    >
      <Languages aria-hidden="true" className="size-5 text-muted-foreground" />
      <span className="sr-only">{t.lang.change}: </span>
      <span lang={to}>{t.lang.other}</span>
    </Link>
  )
}
