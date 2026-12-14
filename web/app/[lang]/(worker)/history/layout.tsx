import { LiteToaster } from "@/components/ui/lite"

export default function HistoryLayout({ children }: LayoutProps<"/[lang]/history">) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <LiteToaster>{children}</LiteToaster>
    </div>
  )
}
