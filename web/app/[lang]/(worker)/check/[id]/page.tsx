import type { Metadata } from "next"
import { Suspense } from "react"
import { CheckView } from "@/components/check/check-view"
import { Skeleton } from "@/components/ui/skeleton"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("check")
  return { title: t.verdict.heading, robots: { index: false } }
}

export default function CheckResultPage({ params }: PageProps<"/[lang]/check/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CheckView params={params} />
    </Suspense>
  )
}
