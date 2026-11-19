import type { Metadata } from "next"
import { Suspense } from "react"
import { ResetPassword } from "@/components/staff/sign-in"
import { isDemoMode } from "@/lib/api"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("staff")
  return { title: t.signIn.resetTitle, robots: { index: false } }
}

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetPassword demoMode={isDemoMode} />
    </Suspense>
  )
}
