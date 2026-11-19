"use client"

import { FlaskConical } from "lucide-react"
import { useI18n } from "@/lib/i18n/client"

/** Thin, always-present notice that the app runs on demo data. */
export function DemoStrip() {
  const { t } = useI18n()
  return (
    <div className="border-b bg-surface-2 text-muted-foreground">
      <p className="container-app flex items-start gap-2 py-1.5 text-caption">
        <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          <strong className="font-semibold text-foreground">{t.common.demoData}:</strong>{" "}
          {t.common.demoDataLong}
        </span>
      </p>
    </div>
  )
}
