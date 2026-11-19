import type { Metadata } from "next"
import { Suspense } from "react"
import { UploadFlow } from "@/components/check/upload-flow"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("check")
  return { title: t.upload.title }
}

export default async function CheckPage() {
  const t = await getSection("check")
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-h1">{t.upload.title}</h1>
      <p className="mt-1 mb-6 text-body-lg text-muted-foreground">{t.upload.lead}</p>
      <Suspense fallback={<div className="min-h-64" aria-hidden="true" />}>
        <UploadFlow />
      </Suspense>
    </div>
  )
}
