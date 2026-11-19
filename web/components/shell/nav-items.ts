import { GraduationCap, IdCard, Info, ScanSearch, type LucideIcon } from "lucide-react"
import type { Locale } from "@/lib/i18n/config"

export type NavKey = "check" | "coach" | "passport" | "about"

export const workerNav: { key: NavKey; icon: LucideIcon; path: string }[] = [
  { key: "check", icon: ScanSearch, path: "" },
  { key: "coach", icon: GraduationCap, path: "/coach" },
  { key: "passport", icon: IdCard, path: "/passport" },
  { key: "about", icon: Info, path: "/about" },
]

export function navHref(lang: Locale, path: string) {
  return `/${lang}${path}`
}

/** "Check" owns the home page and the whole /check flow. */
export function isNavActive(pathname: string, lang: Locale, path: string) {
  const base = `/${lang}`
  if (path === "") {
    return pathname === base || pathname === `${base}/` || pathname.startsWith(`${base}/check`)
  }
  return pathname.startsWith(base + path)
}
