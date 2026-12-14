import { z } from "zod"
import { COUNTRIES } from "@/lib/countries"

/**
 * "Enter details manually": the backend has no structured-fields input (docs/FRONTEND_GAPS.md), so
 * the form is turned into a short labelled text and sent as a normal text check. The same rules then
 * read it as they would a pasted offer, and every decision still comes from them.
 */

export type ManualErrorKey = "needAgencyOrLicence" | "countryRequired" | "feeInvalid" | "dateFuture" | "dateInvalid" | "tooLong"

const BN_DIGITS = "০১২৩৪৫৬৭৮৯"
/** Bangla digits to ASCII, and drop thousands separators and a currency word. */
export function normaliseAmount(raw: string): string {
  return raw
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[,\s]/g, "")
    .replace(/(taka|tk|bdt|টাকা|৳)/gi, "")
}

const optionalText = (max: number) => z.string().trim().max(max, "tooLong")

export const manualEntrySchema = z
  .object({
    agencyName: optionalText(120),
    licenceNumber: optionalText(40),
    country: z.string().refine((c) => COUNTRIES.some((x) => x.code === c), "countryRequired"),
    job: optionalText(80),
    feeBdt: z
      .string()
      .transform(normaliseAmount)
      .refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) > 0 && Number(v) < 1e9), "feeInvalid"),
    date: z
      .string()
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "dateInvalid")
      .refine((v) => v === "" || v <= new Date().toISOString().slice(0, 10), "dateFuture"),
  })
  .refine((v) => v.agencyName !== "" || v.licenceNumber !== "", { message: "needAgencyOrLicence", path: ["agencyName"] })

export type ManualEntry = z.input<typeof manualEntrySchema>
export const emptyManualEntry: ManualEntry = { agencyName: "", licenceNumber: "", country: "", job: "", feeBdt: "", date: "" }

export type ManualResult =
  | { ok: true; text: string }
  | { ok: false; errors: Partial<Record<keyof ManualEntry, ManualErrorKey>> }

const LABELS = {
  bn: { agency: "এজেন্সি", licence: "লাইসেন্স নম্বর", country: "দেশ", job: "কাজ", fee: "মোট খরচ", date: "তারিখ", taka: "টাকা" },
  en: { agency: "Agency", licence: "Recruiting licence no", country: "Country", job: "Job", fee: "Total cost", date: "Date", taka: "taka" },
}

/** Validate the form and build the text the rules will read (labels in the worker's language). */
export function buildManualText(entry: ManualEntry, lang: "bn" | "en"): ManualResult {
  const parsed = manualEntrySchema.safeParse(entry)
  if (!parsed.success) {
    const errors: Partial<Record<keyof ManualEntry, ManualErrorKey>> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof ManualEntry
      if (field && !errors[field]) errors[field] = issue.message as ManualErrorKey
    }
    return { ok: false, errors }
  }
  const v = parsed.data
  const l = LABELS[lang]
  const country = COUNTRIES.find((c) => c.code === v.country)!
  const lines = [
    v.agencyName && `${l.agency}: ${v.agencyName}`,
    v.licenceNumber && `${l.licence}: ${v.licenceNumber.toUpperCase()}`,
    `${l.country}: ${country.name[lang]}`,
    v.job && `${l.job}: ${v.job}`,
    v.feeBdt && `${l.fee}: ${v.feeBdt} ${l.taka}`,
    v.date && `${l.date}: ${v.date}`,
  ].filter(Boolean)
  return { ok: true, text: lines.join("\n") }
}
