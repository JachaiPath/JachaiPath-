"use client"

import { usePathname, useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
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
  const [session, setSession] = useState<{ pathname: string; me: StaffMe } | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const router = useRouter()
  const pathname = usePathname()
  const { lang, t } = useI18n()
  const me = session?.pathname === pathname ? session.me : null

  useEffect(() => {
    let alive = true
    const expired = () => {
      setSession(null)
      router.replace(`/${lang}/staff/sign-in?next=${encodeURIComponent(pathname)}`)
    }
    window.addEventListener("jp:session-expired", expired)
    api.staff
      .me()
      .then((m) => {
        if (alive) { setError(false); setSession({ pathname, me: m }) }
      })
      .catch((e) => {
        if (!alive) return
        setSession(null)
        setError(true)
        if (isApiError(e) && e.code === "unauthorized") {
          router.replace(`/${lang}/staff/sign-in?next=${encodeURIComponent(pathname)}`)
        }
      })
    return () => {
      alive = false
      window.removeEventListener("jp:session-expired", expired)
    }
  }, [router, pathname, lang, attempt])

  const can = useCallback((m: string, a: string) => !!me?.permissions[m]?.includes(a), [me])
  const signOut = useCallback(async () => {
    try {
      await api.staff.logout()
      setSession(null)
      router.replace(`/${lang}/staff/sign-in`)
    } catch {
      setSession(null)
      setError(true)
    }
  }, [router, lang])

  if (error) return (
    <div role="alert" className="container-read py-8">
      <p>{t.states.errorTitle}</p>
      <Button onClick={() => { setError(false); setAttempt(n => n + 1) }}>{t.states.retry}</Button>
    </div>
  )
  if (!me) return <>{fallback}</>
  return <StaffContext.Provider value={{ me, can, signOut }}>{children}</StaffContext.Provider>
}

export function useStaff(): Ctx {
  const v = useContext(StaffContext)
  if (!v) throw new Error("useStaff outside <StaffProvider>")
  return v
}
