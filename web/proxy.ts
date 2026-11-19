import { NextResponse, type NextRequest } from "next/server"
import { defaultLocale, isLocale, LOCALE_COOKIE } from "@/lib/i18n/config"

const STAFF_AREAS = new Set(["officer", "admin"])

/**
 * 1. Every page lives under /bn or /en. A path without a language goes to the
 *    language the visitor picked last time, otherwise Bangla.
 * 2. Staff areas need a session cookie; without one, go to sign-in. (This is
 *    the route-level guard; the API still checks the session and role on
 *    every request.)
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const parts = pathname.split("/")
  const first = parts[1]

  if (!isLocale(first)) {
    const saved = request.cookies.get(LOCALE_COOKIE)?.value
    const lang = isLocale(saved) ? saved : defaultLocale
    const url = request.nextUrl.clone()
    url.pathname = `/${lang}${pathname === "/" ? "" : pathname}`
    return NextResponse.redirect(url)
  }

  if (STAFF_AREAS.has(parts[2] ?? "") && !request.cookies.get("jp_session")) {
    const url = request.nextUrl.clone()
    url.pathname = `/${first}/staff/sign-in`
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`
    return NextResponse.redirect(url)
  }
}

export const config = {
  // Skip Next internals, the API proxy and any file with an extension
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
}
