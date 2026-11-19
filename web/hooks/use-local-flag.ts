"use client"

import { useCallback, useSyncExternalStore } from "react"

const EVENT = "jp:local-flag"

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1"
  } catch {
    return false
  }
}

/**
 * A boolean kept in localStorage (per-device convenience only, e.g. demo
 * switches). Falls back to `false` when storage is blocked.
 */
export function useLocalFlag(key: string): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("storage", onChange)
      window.addEventListener(EVENT, onChange)
      return () => {
        window.removeEventListener("storage", onChange)
        window.removeEventListener(EVENT, onChange)
      }
    },
    () => read(key),
    () => false
  )
  const set = useCallback(
    (on: boolean) => {
      try {
        if (on) window.localStorage.setItem(key, "1")
        else window.localStorage.removeItem(key)
      } catch {
        /* storage blocked: the switch simply won't persist */
      }
      window.dispatchEvent(new Event(EVENT))
    },
    [key]
  )
  return [value, set]
}
