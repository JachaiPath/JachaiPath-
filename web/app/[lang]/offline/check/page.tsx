import { LiteToaster } from "@/components/ui/lite"
import { OfflineResult } from "@/components/check/offline-result"
import { SectionProvider } from "@/lib/i18n/section-client"
import { getSection } from "@/lib/i18n/server"

export default async function OfflineCheckPage() {
  return (
    <main className="container-read py-8">
      <SectionProvider name="check" dict={await getSection("check")}>
        <LiteToaster><OfflineResult /></LiteToaster>
      </SectionProvider>
    </main>
  )
}
