import type { Metadata } from "next"
import { Suspense } from "react"
import { SignIn } from "@/components/staff/sign-in"
import { isDemoMode } from "@/lib/api"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("staff")
  return { title: t.signIn.title, robots: { index: false } }
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignIn demoMode={isDemoMode && process.env.NEXT_PUBLIC_DEMO_STAFF !== "false"} />
    </Suspense>
  )
}
