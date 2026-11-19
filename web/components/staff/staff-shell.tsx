"use client"

import {
  ClipboardList, FileClock, FlaskConical, Gavel, Grid3x3, LayoutDashboard, LogOut, Menu, Network, Scale, Settings, ShieldAlert, Users,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, type ReactNode } from "react"
import { LogoMark } from "@/components/brand/logo"
import { LangToggle } from "@/components/shell/lang-toggle"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"
import { StaffProvider, useStaff } from "./staff-context"

type NavItem = { key: keyof ReturnType<typeof useSection<"staff">>["shell"]["nav"]; href: string; icon: LucideIcon; module: string; action: string }

const REVIEW: NavItem[] = [
  { key: "overview", href: "/officer", icon: LayoutDashboard, module: "dashboard", action: "view" },
  { key: "agencies", href: "/officer/agencies", icon: ShieldAlert, module: "agencies", action: "view" },
  { key: "network", href: "/officer/network", icon: Network, module: "network", action: "view" },
  { key: "appeals", href: "/officer/appeals", icon: Gavel, module: "appeals", action: "view" },
]
const ADMIN: NavItem[] = [
  { key: "rules", href: "/admin/rules", icon: Scale, module: "rules", action: "view" },
  { key: "users", href: "/admin/users", icon: Users, module: "users", action: "view" },
  { key: "audit", href: "/admin/audit", icon: FileClock, module: "audit", action: "view" },
  { key: "permissions", href: "/admin/permissions", icon: Grid3x3, module: "permissions", action: "view" },
  { key: "settings", href: "/admin/settings", icon: Settings, module: "settings", action: "view" },
]

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useSection("staff").shell
  const { lang } = useI18n()
  const { can } = useStaff()
  const pathname = usePathname()
  const groups = [
    { label: t.groups.review, items: REVIEW.filter((i) => can(i.module, i.action)) },
    { label: t.groups.admin, items: ADMIN.filter((i) => can(i.module, i.action)) },
  ].filter((g) => g.items.length)
  return (
    <nav aria-label={t.menu} className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-1 text-caption font-semibold text-subtle-foreground">{g.label}</p>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => {
              const href = `/${lang}${item.href}`
              const active = item.href === "/officer" ? pathname === href : pathname.startsWith(href)
              return (
                <li key={item.key}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-12",
                      active && "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                  >
                    <item.icon aria-hidden="true" className="size-5 shrink-0" />
                    {t.nav[item.key]}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function UserBox() {
  const t = useSection("staff").shell
  const { me, signOut } = useStaff()
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="min-w-0 truncate text-sm font-semibold" title={me.user.email}>
        {me.user.displayName}
      </p>
      <p className="min-w-0 break-all text-caption text-subtle-foreground">{me.user.email}</p>
      <Badge variant="secondary">{t.roles[me.user.role]}</Badge>
      <Button variant="outline" size="sm" className="mt-1" onClick={() => void signOut()}>
        <LogOut aria-hidden="true" />
        {t.signOut}
      </Button>
    </div>
  )
}

function Frame({ children }: { children: ReactNode }) {
  const t = useSection("staff").shell
  const { lang } = useI18n()
  const { me } = useStaff()
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        {useI18n().t.common.skipToContent}
      </a>
      {me.demoMode && (
        <div className="border-b bg-surface-2 px-4 py-1.5 text-caption text-muted-foreground md:px-6">
          <p className="flex items-start gap-2">
            <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.demoBanner}
          </p>
        </div>
      )}
      <header className="sticky top-0 z-40 flex min-h-14 items-center gap-3 border-b bg-card px-3 md:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label={t.menu}>
          <Menu aria-hidden="true" />
        </Button>
        <Link href={`/${lang}/officer`} className="flex min-h-12 items-center gap-2.5 rounded-md py-1">
          <LogoMark className="size-7" />
          <span className="text-body font-semibold">{useI18n().t.common.appName}</span>
          <span className="hidden text-sm text-muted-foreground sm:inline">· {t.roles[me.user.role]}</span>
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <Link href={`/${lang}`} className="hidden min-h-10 items-center rounded-md px-3 text-sm text-primary underline underline-offset-4 md:inline-flex">
            {t.workerSite}
          </Link>
          <LangToggle className="min-h-10" />
          <ThemeToggle />
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-60 shrink-0 flex-col justify-between gap-6 border-r bg-sidebar p-4 lg:flex">
          <NavList />
          <UserBox />
        </aside>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-72 gap-6 p-4" closeLabel={useI18n().t.common.close}>
            <SheetTitle className="sr-only">{t.menu}</SheetTitle>
            <div className="mt-10 flex flex-1 flex-col justify-between gap-6">
              <NavList onNavigate={() => setOpen(false)} />
              <UserBox />
            </div>
          </SheetContent>
        </Sheet>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}

export function StaffShell({ children }: { children: ReactNode }) {
  const t = useSection("staff").shell
  return (
    <StaffProvider
      fallback={
        <div className="flex min-h-dvh flex-col gap-4 p-8" aria-busy="true">
          <span role="status" className="sr-only">
            {t.checkingSession}
          </span>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <Frame>{children}</Frame>
    </StaffProvider>
  )
}

/** Shown when a page's permission is missing (the API would refuse too). */
export function Forbidden() {
  const t = useSection("staff").shell
  return (
    <div role="alert" className="flex items-center gap-3 rounded-lg border border-unverified-border bg-unverified-soft p-5 text-body">
      <ClipboardList aria-hidden="true" className="size-6 shrink-0 text-unverified-solid" />
      {t.forbidden}
    </div>
  )
}

export function RequirePermission({ module, action, children }: { module: string; action: string; children: ReactNode }) {
  const { can } = useStaff()
  return can(module, action) ? <>{children}</> : <Forbidden />
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <h1 className="text-h1">{title}</h1>
        {lead && <p className="mt-1 text-body text-muted-foreground">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
