import { Suspense } from "react"
import { BottomNav, BottomNavView } from "@/components/shell/bottom-nav"
import { DemoStrip } from "@/components/shell/demo-strip"
import { EmergencyHelp } from "@/components/shell/emergency-help"
import { Footer } from "@/components/shell/footer"
import { SkipLink } from "@/components/shell/skip-link"
import { TopBar, TopBarView } from "@/components/shell/top-bar"
import { isDemoMode } from "@/lib/api"

/** Worker-facing shell: calm, one column, bottom tabs on phones. */
export default function WorkerLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <SkipLink />
      {isDemoMode && <DemoStrip />}
      <Suspense fallback={<TopBarView pathname={null} />}>
        <TopBar />
      </Suspense>
      <main id="main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer />
      <EmergencyHelp />
      <Suspense fallback={<BottomNavView pathname={null} />}>
        <BottomNav />
      </Suspense>
    </>
  )
}
