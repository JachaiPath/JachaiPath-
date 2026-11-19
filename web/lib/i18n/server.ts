import { lang } from "next/root-params"
import { notFound } from "next/navigation"
import { isLocale, type Locale } from "./config"
import type { Dictionary } from "./types"

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  bn: () => import("./dictionaries/bn").then((m) => m.default),
  en: () => import("./dictionaries/en").then((m) => m.default),
}

/** Current locale from the root `[lang]` segment. 404s on anything else. */
export async function getLocale(): Promise<Locale> {
  const value = await lang()
  if (!isLocale(value)) notFound()
  return value
}

export async function getDictionary(locale?: Locale): Promise<Dictionary> {
  return loaders[locale ?? (await getLocale())]()
}

/** One area's strings in the current language (see lib/i18n/sections). */
export async function getSection<K extends import("./sections").SectionName>(
  name: K
): Promise<import("./sections").SectionDict<K>> {
  const { sections } = await import("./sections")
  const lang = await getLocale()
  return sections[name][lang] as import("./sections").SectionDict<K>
}
