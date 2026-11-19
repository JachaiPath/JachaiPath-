import type { Metadata } from "next"
import { StaffShell } from "@/components/staff/staff-shell"
import { SectionProvider } from "@/lib/i18n/section-client"
import { getSection } from "@/lib/i18n/server"

export const metadata: Metadata = { robots: { index: false } }

/*
 * Staff screens render behind a client-side session check (the API decides
 * access), so there is nothing to prerender for instant-navigation checks.
 */
export const instant = false

/** Officer + admin area: role-aware shell; the dashboard code never ships to worker pages. */
export default async function StaffLayout({ children }: LayoutProps<"/[lang]">) {
  const dict = await getSection("staff")
  return (
    <SectionProvider name="staff" dict={dict}>
      <StaffShell>{children}</StaffShell>
    </SectionProvider>
  )
}
