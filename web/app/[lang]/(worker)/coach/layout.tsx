import { SectionProvider } from "@/lib/i18n/section-client"
import { getSection } from "@/lib/i18n/server"

export default async function CoachLayout({ children }: LayoutProps<"/[lang]/coach">) {
  const dict = await getSection("coach")
  return (
    <SectionProvider name="coach" dict={dict}>
      <div className="container-read py-6 md:py-10">{children}</div>
    </SectionProvider>
  )
}
