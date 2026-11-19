"use client"

import { FlaskConical } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { useI18n } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"

export function DemoDataBadge({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <Badge variant="neutral" className={cn("font-semibold", className)}>
      <FlaskConical aria-hidden="true" />
      {t.common.demoData}
    </Badge>
  )
}
