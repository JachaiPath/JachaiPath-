import { intlLocale, type Locale } from "./i18n/config"

/**
 * Locale-aware formatting. Bangla uses Bangla digits and lakh grouping
 * (১,৬৫,০০০); English uses international grouping (165,000) to match the
 * figures in official English-language circulars.
 *
 * Identifiers (licence numbers, phone numbers, reference codes) are NOT passed
 * through here: they are shown exactly as printed so people can match them
 * against the document in their hand.
 */

const TZ = "Asia/Dhaka"
const numberCache = new Map<string, Intl.NumberFormat>()

function nf(locale: Locale, opts: Intl.NumberFormatOptions = {}) {
  const key = locale + JSON.stringify(opts)
  let f = numberCache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(intlLocale[locale], opts)
    numberCache.set(key, f)
  }
  return f
}

export function formatNumber(
  value: number,
  locale: Locale,
  opts?: Intl.NumberFormatOptions
): string {
  return nf(locale, opts).format(value)
}

/** Whole taka. "১,৬৫,০০০ টাকা" / "Tk 165,000". */
export function formatTaka(value: number, locale: Locale): string {
  const n = formatNumber(Math.round(value), locale, { maximumFractionDigits: 0 })
  return locale === "bn" ? `${n} টাকা` : `Tk ${n}`
}

/** Foreign currency amount with its ISO code, e.g. "SAR 1,500". */
export function formatForeign(
  value: number,
  currency: string,
  locale: Locale
): string {
  const n = formatNumber(value, locale, { maximumFractionDigits: 0 })
  return `${currency} ${n}`
}

export function formatPercent(
  fraction: number,
  locale: Locale,
  digits = 0
): string {
  return formatNumber(fraction, locale, {
    style: "percent",
    maximumFractionDigits: digits,
  })
}

/** "১৫ নভেম্বর, ২০২৬" / "15 November 2026". Accepts ISO date strings. */
export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TZ,
  }).format(new Date(iso))
}

/** "১৫ নভে, ২০২৬" / "15 Nov 2026" for dense tables. */
export function formatDateShort(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  }).format(new Date(iso))
}

export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: locale === "en",
    timeZone: TZ,
  }).format(new Date(iso))
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯"

/** Convert ASCII digits in a short UI string (e.g. "Step 2 of 6"). */
export function localDigits(text: string | number, locale: Locale): string {
  const s = String(text)
  return locale === "bn" ? s.replace(/[0-9]/g, (d) => BN_DIGITS[+d]) : s
}
