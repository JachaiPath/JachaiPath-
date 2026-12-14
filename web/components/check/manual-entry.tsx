"use client"

import { Loader2 } from "lucide-react"
import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { COUNTRIES } from "@/lib/countries"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { buildManualText, emptyManualEntry, type ManualEntry, type ManualErrorKey } from "@/lib/manual-entry"
import { cn } from "@/lib/utils"

/**
 * "Enter details manually". The form becomes a short labelled text that is checked like a pasted
 * offer (lib/manual-entry.ts), so the same written rules decide. Values survive errors and retries.
 */
export function ManualEntryForm({
  busy,
  onSubmit,
  onCancel,
}: {
  busy: boolean
  onSubmit: (text: string) => void
  onCancel: () => void
}) {
  const t = useSection("check").upload
  const f = t.manualForm
  const { lang } = useI18n()
  const id = useId()
  const [entry, setEntry] = useState<ManualEntry>(emptyManualEntry)
  const [errors, setErrors] = useState<Partial<Record<keyof ManualEntry, ManualErrorKey>>>({})

  const set = (key: keyof ManualEntry) => (value: string) => {
    setEntry((e) => ({ ...e, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const result = buildManualText(entry, lang)
    if (!result.ok) {
      setErrors(result.errors)
      const first = (Object.keys(result.errors) as (keyof ManualEntry)[])[0]
      if (first) document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setErrors({})
    onSubmit(result.text)
  }

  const field = (key: keyof ManualEntry, label: string, opts: { optional?: boolean; hint?: string; children?: React.ReactNode } & React.ComponentProps<"input"> = {}) => {
    const { optional, hint, children, ...input } = opts
    const err = errors[key]
    const describedBy = [hint && `${id}-${key}-hint`, err && `${id}-${key}-error`].filter(Boolean).join(" ") || undefined
    return (
      <div className="grid gap-2">
        <Label htmlFor={`${id}-${key}`} className="text-body font-semibold">
          {label}
          {optional && <span className="ml-1 font-normal text-muted-foreground">({f.optional})</span>}
        </Label>
        {children ?? (
          <Input
            id={`${id}-${key}`}
            value={entry[key]}
            onChange={(e) => set(key)(e.target.value)}
            aria-invalid={!!err}
            aria-describedby={describedBy}
            className={cn("h-12 text-base", err && "border-risk-solid")}
            {...input}
          />
        )}
        {hint && (
          <p id={`${id}-${key}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )}
        {err && (
          <p id={`${id}-${key}-error`} className="text-sm font-medium text-risk">
            {f.errors[err]}
          </p>
        )}
      </div>
    )
  }

  const hasErrors = Object.values(errors).some(Boolean)

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5 rounded-xl border bg-card p-4 elev-1 md:p-6" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="text-h2">
          {f.title}
        </h2>
        <p className="mt-1 text-body text-muted-foreground">{f.lead}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {field("agencyName", f.agency, { autoComplete: "off", maxLength: 120 })}
        {field("licenceNumber", f.licence, { hint: f.licenceHint, autoComplete: "off", maxLength: 40, className: cn("h-12 font-mono text-base uppercase", errors.licenceNumber && "border-risk-solid") })}
        {field("country", f.country, {
          children: (
            <select
              id={`${id}-country`}
              value={entry.country}
              onChange={(e) => set("country")(e.target.value)}
              aria-invalid={!!errors.country}
              aria-describedby={errors.country ? `${id}-country-error` : undefined}
              className={cn(
                "h-12 w-full rounded-md border border-input bg-card px-3 text-base focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                errors.country && "border-risk-solid",
                !entry.country && "text-muted-foreground"
              )}
            >
              <option value="">{f.countryPick}</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code} className="text-foreground">
                  {c.name[lang]}
                </option>
              ))}
            </select>
          ),
        })}
        {field("job", f.job, { optional: true, autoComplete: "off", maxLength: 80 })}
        {field("feeBdt", f.fee, { optional: true, hint: f.feeHint, inputMode: "numeric", autoComplete: "off" })}
        {field("date", f.date, { optional: true, type: "date", max: new Date().toISOString().slice(0, 10) })}
      </div>
      {hasErrors && (
        <p role="alert" className="text-body font-medium text-risk">
          {f.fixErrors}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy}>
          {busy ? <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : null}
          {busy ? t.sending : t.start}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onCancel}>
          {f.back}
        </Button>
      </div>
    </form>
  )
}
