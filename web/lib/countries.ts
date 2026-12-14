import type { Localized } from "@/lib/api/types"

/**
 * Destination countries the rules know (data/countries/<code>/country.json). There is no countries
 * endpoint yet (docs/FRONTEND_GAPS.md), so the list is kept here; a unit test fails if it drifts
 * from the data folder.
 */
export const COUNTRIES: { code: string; name: Localized }[] = [
  { code: "SA", name: { bn: "সৌদি আরব", en: "Saudi Arabia" } },
  { code: "MY", name: { bn: "মালয়েশিয়া", en: "Malaysia" } },
  { code: "QA", name: { bn: "কাতার", en: "Qatar" } },
  { code: "AE", name: { bn: "সংযুক্ত আরব আমিরাত", en: "United Arab Emirates" } },
  { code: "KW", name: { bn: "কুয়েত", en: "Kuwait" } },
  { code: "OM", name: { bn: "ওমান", en: "Oman" } },
]
