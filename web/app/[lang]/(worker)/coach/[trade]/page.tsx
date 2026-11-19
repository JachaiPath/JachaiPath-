import type { Metadata } from "next"
import { Suspense } from "react"
import { CoachSession } from "@/components/coach/coach"
import { Skeleton } from "@/components/ui/skeleton"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("coach")
  return { title: t.title }
}

export default function CoachTradePage({ params }: PageProps<"/[lang]/coach/[trade]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <CoachSession params={params} />
    </Suspense>
  )
}
