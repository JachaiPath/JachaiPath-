"use client"

import { usePathname, useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { api, isApiError, type StaffMe } from "@/lib/api"
import { useI18n } from "@/lib/i18n/client"

type Ctx = {
  me: StaffMe
  can: (module: string, action: string) => boolean
  signOut: () => Promise<void>
}

const StaffContext = createContext<Ctx | null>(null)

/**
 * Component-level guard: loads the session, sends signed-out visitors to the
 * sign-in page, and exposes `can()` so screens hide what a role can't do.
 * (The API enforces the same matrix on every request.)
 */
export function StaffProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [me, setMe] = useState<StaffMe | null>(null)
  const router = useRouter()
  const pathname = usePathname()
  const { lang } = useI18n()

  useEffect(() => {
    let alive = true
    api.staff
      .me()
      .then((m) => alive && setMe(m))
      .catch((e) => {
        if (!alive) return
        if (isApiError(e) && e.code === "unauthorized") {
          router.replace(`/${lang}/staff/sign-in?next=${encodeURIComponent(pathname)}`)
        }
      })
    return () => {
      alive = false
    }
  }, [router, pathname, lang])

  const can = useCallback((m: string, a: string) => !!me?.permissions[m]?.includes(a), [me])
  const signOut = useCallback(async () => {
    try {
      await api.staff.logout()
    } finally {
      router.replace(`/${lang}/staff/sign-in`)
    }
  }, [router, lang])

  if (!me) return <>{fallback}</>
  return <StaffContext.Provider value={{ me, can, signOut }}>{children}</StaffContext.Provider>
}

export function useStaff(): Ctx {
  const v = useContext(StaffContext)
  if (!v) throw new Error("useStaff outside <StaffProvider>")
  return v
}
