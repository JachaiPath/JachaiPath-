import type { Metadata } from "next"
import { Suspense } from "react"
import { RuleTables } from "@/components/staff/admin"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("staff")
  return { title: t.rules.title }
}

/** Rendered behind the client-side session check; see the staff layout. */
export const instant = false

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RuleTables />
    </Suspense>
  )
}
