import type { Metadata } from "next"
import { DesignSystem } from "@/components/design/design-system"
import { getDictionary } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary()
  return { title: t.footer.designSystem, robots: { index: false } }
}

export default function DesignPage() {
  return <DesignSystem />
}
