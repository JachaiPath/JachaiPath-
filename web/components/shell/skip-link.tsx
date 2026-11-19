import { getDictionary } from "@/lib/i18n/server"

export async function SkipLink() {
  const t = await getDictionary()
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
    >
      {t.common.skipToContent}
    </a>
  )
}
