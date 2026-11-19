import { LiteToaster } from "@/components/ui/lite"
import { SectionProvider } from "@/lib/i18n/section-client"
import { getSection } from "@/lib/i18n/server"

export default async function CheckLayout({ children }: LayoutProps<"/[lang]/check">) {
  const dict = await getSection("check")
  return (
    <SectionProvider name="check" dict={dict}>
      <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8 md:py-10"><LiteToaster>{children}</LiteToaster></div>
    </SectionProvider>
  )
}
