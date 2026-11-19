import type { Metadata, Viewport } from "next"
import { notFound } from "next/navigation"
import "../globals.css"
import { Providers } from "@/components/providers"
import { OfflineBanner } from "@/components/shell/offline-banner"
import { ServiceWorkerRegister } from "@/components/shell/sw-register"
import { bengali, inter } from "@/lib/fonts"
import { isLocale, locales } from "@/lib/i18n/config"
import { getDictionary } from "@/lib/i18n/server"

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary()
  return {
    title: { default: t.meta.title, template: `%s · ${t.common.appName}` },
    description: t.meta.description,
    applicationName: t.common.appName,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icons/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: "/icons/apple-touch-icon.png",
    },
    appleWebApp: { capable: true, title: t.common.appName, statusBarStyle: "default" },
    formatDetection: { telephone: false },
    alternates: { languages: { bn: "/bn", en: "/en" } },
  }
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141a22" },
  ],
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const dict = await getDictionary(lang)

  return (
    <html
      lang={lang}
      suppressHydrationWarning
      className={`${inter.variable} ${bengali.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <Providers lang={lang} dict={dict}>
          <OfflineBanner />
          {children}
        </Providers>
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
