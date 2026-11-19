"use client"

import { ThemeProvider } from "next-themes"
import type { ReactNode } from "react"
import { I18nProvider } from "@/lib/i18n/client"
import type { Locale } from "@/lib/i18n/config"
import type { Dictionary } from "@/lib/i18n/types"

/*
 * Kept deliberately small: every byte here ships on every page.
 * Toasts and tooltips are mounted only by the screens that use them.
 */
export function Providers({
  lang,
  dict,
  children,
}: {
  lang: Locale
  dict: Dictionary
  children: ReactNode
}) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider lang={lang} dict={dict}>
        {children}
      </I18nProvider>
    </ThemeProvider>
  )
}
