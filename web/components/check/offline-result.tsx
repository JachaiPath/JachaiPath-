"use client"

import { useEffect, useState } from "react"
import { cachedResult } from "@/lib/client-store"
import type { CheckStatus } from "@/lib/api/types"
import { useI18n } from "@/lib/i18n/client"
import { VerdictView } from "./verdict-view"

export function OfflineResult() {
  const { t } = useI18n()
  const [result, setResult] = useState<CheckStatus | null>(null)
  useEffect(() => {
    const id = location.pathname.split("/").filter(Boolean).pop()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read device storage after hydration
    if (id) setResult(cachedResult(id))
  }, [])
  return result?.evidence ? <VerdictView status={result} fromCache /> : <p role="status">{t.offline.pageBody}</p>
}
