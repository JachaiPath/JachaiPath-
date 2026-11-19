"use client"

import type { ReactNode } from "react"
import type { Resource } from "@/hooks/use-resource"
import { EmptyState, ErrorState, LoadingAnnouncement, OfflineState } from "./states"

/**
 * The one way data views render their states: skeleton while loading,
 * an empty state, an error with retry, or an offline message.
 */
export function DataView<T>({
  resource,
  skeleton,
  empty,
  children,
}: {
  resource: Resource<T>
  skeleton: ReactNode
  empty?: ReactNode
  children: (data: T) => ReactNode
}) {
  switch (resource.status) {
    case "loading":
      return (
        <div aria-busy="true">
          <LoadingAnnouncement />
          <div aria-hidden="true">{skeleton}</div>
        </div>
      )
    case "offline":
      return <OfflineState onRetry={resource.retry} />
    case "error":
      return <ErrorState onRetry={resource.retry} />
    case "empty":
      return <>{empty ?? <EmptyState />}</>
    case "ready":
      return <>{children(resource.data as T)}</>
  }
}
