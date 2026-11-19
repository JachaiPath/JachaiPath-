import type { Metadata } from "next"
import { Suspense } from "react"
import { Network } from "@/components/staff/network"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("staff")
  return { title: t.network.title }
}

/** Rendered behind the client-side session check; see the staff layout. */
export const instant = false

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Network />
    </Suspense>
  )
}
