import type { Metadata } from "next"
import { Suspense } from "react"
import { Agencies } from "@/components/staff/agencies"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("staff")
  return { title: t.agencies.title }
}

/** Rendered behind the client-side session check; see the staff layout. */
export const instant = false

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Agencies />
    </Suspense>
  )
}
