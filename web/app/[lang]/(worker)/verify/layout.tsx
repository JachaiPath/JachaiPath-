import { SectionProvider } from "@/lib/i18n/section-client"
import { getSection } from "@/lib/i18n/server"

export default async function VerifyLayout({ children }: LayoutProps<"/[lang]/verify">) {
  const dict = await getSection("passport")
  return (
    <SectionProvider name="passport" dict={dict}>
      <div className="container-read py-6 md:py-10">{children}</div>
    </SectionProvider>
  )
}
