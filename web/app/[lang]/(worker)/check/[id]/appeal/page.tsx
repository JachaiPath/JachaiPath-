import type { Metadata } from "next"
import { Suspense } from "react"
import { AppealForm } from "@/components/check/appeal-form"
import { Skeleton } from "@/components/ui/skeleton"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("check")
  return { title: t.appeal.title, robots: { index: false } }
}

export default function AppealPage({ params }: PageProps<"/[lang]/check/[id]/appeal">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <AppealForm params={params} />
    </Suspense>
  )
}
