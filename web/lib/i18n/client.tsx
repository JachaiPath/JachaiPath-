"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { Locale } from "./config"
import type { Dictionary } from "./types"

type I18nValue = { lang: Locale; t: Dictionary }

const I18nContext = createContext<I18nValue | null>(null)

/**
 * The server layout passes only the current language's dictionary, so the
 * other language never ships to the browser.
 */
export function I18nProvider({
  lang,
  dict,
  children,
}: {
  lang: Locale
  dict: Dictionary
  children: ReactNode
}) {
  return (
    <I18nContext.Provider value={{ lang, t: dict }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>")
  return value
}
