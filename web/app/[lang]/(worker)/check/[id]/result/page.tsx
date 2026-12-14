import type { Metadata } from "next"
import { Suspense } from "react"
import { CheckView } from "@/components/check/check-view"
import { Skeleton } from "@/components/ui/skeleton"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("check")
  return { title: t.verdict.heading, robots: { index: false } }
}

/** Same view as /check/[id]: it shows the live steps until the check is done, then the result. */
export default function CheckResultAliasPage({ params }: PageProps<"/[lang]/check/[id]/result">) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CheckView params={params} />
    </Suspense>
  )
}
