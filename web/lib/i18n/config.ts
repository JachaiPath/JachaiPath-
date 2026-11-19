export const locales = ["bn", "en"] as const
export type Locale = (typeof locales)[number]

/** Bangla is the default for every visitor who has not chosen otherwise. */
export const defaultLocale: Locale = "bn"
export const LOCALE_COOKIE = "jp_lang"

export const isLocale = (value: string | undefined): value is Locale =>
  !!value && (locales as readonly string[]).includes(value)

/** BCP-47 tags used for Intl formatting. bn-BD gives Bangla digits + lakh grouping. */
export const intlLocale: Record<Locale, string> = {
  bn: "bn-BD",
  en: "en-GB",
}

export const otherLocale = (l: Locale): Locale => (l === "bn" ? "en" : "bn")

/** Swap the leading /bn or /en of a pathname. */
export function switchLocalePath(pathname: string, to: Locale): string {
  const parts = pathname.split("/")
  if (isLocale(parts[1])) parts[1] = to
  else parts.splice(1, 0, to)
  return parts.join("/") || `/${to}`
}

/** Replace {name} placeholders. Values are inserted as plain text. */
export function fill(
  template: string,
  values: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in values ? String(values[k]) : m
  )
}
