"use client"

import { CloudOff, Wifi } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useOnline } from "@/hooks/use-online"
import { useI18n } from "@/lib/i18n/client"

/**
 * Announces going offline and coming back. The live region is always in the
 * DOM so screen readers pick up the change.
 */
export function OfflineBanner() {
  const online = useOnline()
  const { t } = useI18n()
  const [showBack, setShowBack] = useState(false)
  const wasOffline = useRef(false)

  useEffect(() => {
    if (!online) {
      wasOffline.current = true
      return
    }
    if (wasOffline.current) {
      wasOffline.current = false
      setShowBack(true)
      const id = setTimeout(() => setShowBack(false), 4000)
      return () => clearTimeout(id)
    }
  }, [online])

  return (
    <div role="status" aria-live="polite" className="no-print">
      {!online && (
        <div className="border-b border-unverified-border bg-unverified-soft text-foreground">
          <p className="container-app flex items-start gap-2 py-2 text-sm font-medium">
            <CloudOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-unverified-solid" />
            {t.offline.banner}
          </p>
        </div>
      )}
      {online && showBack && (
        <div className="border-b border-verified-border bg-verified-soft text-foreground">
          <p className="container-app flex items-center gap-2 py-2 text-sm font-medium">
            <Wifi aria-hidden="true" className="size-5 shrink-0 text-verified-solid" />
            {t.offline.back}
          </p>
        </div>
      )}
    </div>
  )
}
