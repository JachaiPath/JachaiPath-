"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useI18n } from "@/lib/i18n/client"

/**
 * Light/dark switch. Icons and labels are picked with the `dark:` variant, so
 * the server HTML is already correct and nothing flickers on load.
 * (Plain <button>, not <Button>: keeps the class-merge library off the
 * home page's critical bundle.)
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useI18n()
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="inline-flex size-12 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted"
    >
      <Moon aria-hidden="true" className="size-5 dark:hidden" />
      <Sun aria-hidden="true" className="hidden size-5 dark:block" />
      <span className="sr-only dark:hidden">{t.theme.toDark}</span>
      <span className="sr-only hidden dark:inline">{t.theme.toLight}</span>
    </button>
  )
}
