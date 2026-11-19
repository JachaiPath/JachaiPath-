import type { Metadata } from "next"
import { VerifyCredential } from "@/components/passport/verify"
import { getSection } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSection("passport")
  return { title: t.verify.title, robots: { index: false } }
}

/** Public page an employer reaches by scanning the QR code. The credential is in the URL fragment, never sent to a server. */
export default async function VerifyPage() {
  const t = await getSection("passport")
  return (
    <>
      <h1 className="text-h1">{t.verify.title}</h1>
      <p className="mt-1 mb-6 text-body-lg text-muted-foreground">{t.verify.lead}</p>
      <VerifyCredential />
    </>
  )
}
