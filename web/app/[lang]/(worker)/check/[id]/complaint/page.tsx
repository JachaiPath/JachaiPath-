import type { Metadata } from "next"
import { Suspense } from "react"
import { ComplaintEditor } from "@/components/check/complaint-editor"
import { Skeleton } from "@/components/ui/skeleton"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("check")
  return { title: t.complaint.title, robots: { index: false } }
}

export default function ComplaintPage({ params }: PageProps<"/[lang]/check/[id]/complaint">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <ComplaintEditor params={params} />
    </Suspense>
  )
}
