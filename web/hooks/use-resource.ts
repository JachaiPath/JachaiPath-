"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { isApiError } from "@/lib/api/types"

export type ResourceStatus = "loading" | "ready" | "empty" | "error" | "offline"

export interface Resource<T> {
  status: ResourceStatus
  data: T | undefined
  error: unknown
  retry: () => void
}

/** Small in-memory cache so going back to a screen shows data instantly. */
const cache = new Map<string, unknown>()

/**
 * Minimal data hook (no extra library): loading / ready / empty / error /
 * offline, a retry, and an automatic retry when the connection comes back.
 */
export function useResource<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  options: { isEmpty?: (data: T) => boolean } = {}
): Resource<T> {
  const [state, setState] = useState<{
    key: string | null
    status: ResourceStatus
    data: T | undefined
    error: unknown
  }>(() => {
    const cached = key ? (cache.get(key) as T | undefined) : undefined
    return {
      key,
      status: cached !== undefined ? "ready" : "loading",
      data: cached,
      error: undefined,
    }
  })
  const [attempt, setAttempt] = useState(0)
  const fetcherRef = useRef(fetcher)
  const isEmptyRef = useRef(options.isEmpty)
  useEffect(() => {
    fetcherRef.current = fetcher
    isEmptyRef.current = options.isEmpty
  })

  useEffect(() => {
    if (!key) return
    let cancelled = false
    fetcherRef.current().then(
      (data) => {
        if (cancelled) return
        cache.set(key, data)
        const empty = isEmptyRef.current?.(data) ?? false
        setState({ key, status: empty ? "empty" : "ready", data, error: undefined })
      },
      (error: unknown) => {
        if (cancelled) return
        const offline =
          (isApiError(error) && error.code === "offline") || !navigator.onLine
        setState((s) => ({ ...s, key, status: offline ? "offline" : "error", error }))
      }
    )
    return () => {
      cancelled = true
    }
  }, [key, attempt])

  // After an offline failure, try again by itself when the connection returns.
  const isOffline = state.status === "offline"
  useEffect(() => {
    if (!isOffline) return
    const onOnline = () => setAttempt((a) => a + 1)
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [isOffline])

  const retry = useCallback(() => {
    setState((s) => ({ ...s, status: "loading", error: undefined }))
    setAttempt((a) => a + 1)
  }, [])

  const status: ResourceStatus = state.key === key ? state.status : "loading"
  return { status, data: state.key === key ? state.data : undefined, error: state.error, retry }
}
