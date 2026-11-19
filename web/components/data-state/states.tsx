"use client"

import { CloudOff, Inbox, RotateCw, ServerCrash, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/lib/i18n/client"
import { cn } from "@/lib/utils"

function StateFrame({
  icon: Icon,
  title,
  body,
  action,
  tone = "neutral",
  className,
  live,
}: {
  icon: LucideIcon
  title: string
  body?: string
  action?: ReactNode
  tone?: "neutral" | "warning"
  className?: string
  live?: "polite" | "assertive"
}) {
  return (
    <div
      role={live ? (live === "assertive" ? "alert" : "status") : undefined}
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed px-5 py-8 text-center",
        tone === "warning" ? "border-unverified-border bg-unverified-soft/60" : "bg-card",
        className
      )}
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full",
          tone === "warning" ? "bg-card text-unverified-solid" : "bg-surface-2 text-muted-foreground"
        )}
      >
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <div className="max-w-sm">
        <p className="text-h3">{title}</p>
        {body && <p className="mt-1 text-body text-muted-foreground">{body}</p>}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({
  title,
  body,
  icon = Inbox,
  action,
  className,
}: {
  title?: string
  body?: string
  icon?: LucideIcon
  action?: ReactNode
  className?: string
}) {
  const { t } = useI18n()
  return (
    <StateFrame
      icon={icon}
      title={title ?? t.states.emptyTitle}
      body={body ?? t.states.emptyBody}
      action={action}
      className={className}
    />
  )
}

export function ErrorState({
  onRetry,
  title,
  body,
  className,
}: {
  onRetry?: () => void
  title?: string
  body?: string
  className?: string
}) {
  const { t } = useI18n()
  return (
    <StateFrame
      icon={ServerCrash}
      tone="warning"
      live="assertive"
      title={title ?? t.states.errorTitle}
      body={body ?? t.states.errorBody}
      className={className}
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t.states.retry}
          </Button>
        )
      }
    />
  )
}

export function OfflineState({
  onRetry,
  className,
}: {
  onRetry?: () => void
  className?: string
}) {
  const { t } = useI18n()
  return (
    <StateFrame
      icon={CloudOff}
      live="polite"
      title={t.states.offlineTitle}
      body={t.states.offlineBody}
      className={className}
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t.states.retry}
          </Button>
        )
      }
    />
  )
}

/** Screen-reader announcement for skeletons, which are aria-hidden. */
export function LoadingAnnouncement() {
  const { t } = useI18n()
  return (
    <span role="status" className="sr-only">
      {t.states.loading}
    </span>
  )
}
