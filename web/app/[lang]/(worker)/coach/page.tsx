import type { Metadata } from "next"
import { CoachHome } from "@/components/coach/coach"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("coach")
  return { title: t.title, description: t.lead }
}

export default async function CoachPage() {
  const t = await getSection("coach")
  return (
    <>
      <h1 className="text-h1">{t.title}</h1>
      <p className="mt-1 mb-6 text-body-lg text-muted-foreground">{t.lead}</p>
      <CoachHome />
      <p className="mt-6 text-caption text-subtle-foreground">{t.note}</p>
    </>
  )
}
