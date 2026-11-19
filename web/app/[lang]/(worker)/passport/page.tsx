import type { Metadata } from "next"
import { PassportWallet } from "@/components/passport/passport"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("passport")
  return { title: t.title, description: t.lead }
}

export default async function PassportPage() {
  const t = await getSection("passport")
  return (
    <>
      <h1 className="text-h1">{t.title}</h1>
      <p className="mt-1 mb-6 text-body-lg text-muted-foreground">{t.lead}</p>
      <PassportWallet />
    </>
  )
}
