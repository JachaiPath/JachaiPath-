import type { Metadata } from "next"
import { HistoryList } from "@/components/history/history-list"
import { getDictionary } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary()
  return { title: t.history.title, robots: { index: false } }
}

export default async function HistoryPage() {
  const t = await getDictionary()
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-h1">{t.history.title}</h1>
      <p className="mt-1 mb-6 text-body-lg text-muted-foreground">{t.history.lead}</p>
      <HistoryList />
    </div>
  )
}
