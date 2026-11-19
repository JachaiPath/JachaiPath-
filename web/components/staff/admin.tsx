"use client"

import { Check, CheckCircle2, ChevronLeft, ChevronRight, Download, History, Loader2, Pencil, Plus, Power, ShieldAlert, UserPlus, X } from "lucide-react"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { DataView } from "@/components/data-state/data-view"
import { EmptyState } from "@/components/data-state/states"
import { SourceLine } from "@/components/evidence/source-line"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useResource } from "@/hooks/use-resource"
import { api, isApiError, type AuditQuery, type RuleRowOut, type RuleTableId, type StaffRole } from "@/lib/api"
import { formatDateTime, localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"
import { useStaff } from "./staff-context"
import { PageHeader, RequirePermission } from "./staff-shell"

const ROLES: StaffRole[] = ["officer", "reviewer", "data_admin", "super_admin"]

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-sm">
        {label}
      </Label>
      {children}
      {hint && <p className="text-caption text-subtle-foreground">{hint}</p>}
    </div>
  )
}

// ================================================================ rule tables
function rowSummary(r: RuleRowOut, lang: "bn" | "en"): string {
  const d = r.data as Record<string, unknown>
  const loc = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, string>)[lang] : String(v ?? ""))
  switch (r.table) {
    case "licence_snapshot":
      return `${lang === "bn" ? d.name_bn : d.name_en} · ${d.licence_number} · ${d.status}`
    case "cost_ceilings":
      return `${d.country}: ${Number(d.amount_bdt).toLocaleString("en-US")} BDT`
    case "exchange_rates":
      return `1 ${d.currency} = ${d.bdt_per_unit} BDT`
    case "route_rules":
      return `${loc(d.title)} (${(d.patterns as string[]).length})`
    case "text_signals":
      return `${loc(d.title)} · w${d.weight}`
    case "complaint_channels":
      return `${loc(d.name)}${d.value ? ` · ${d.value}` : ""}`
    default:
      return r.rowKey
  }
}

export function RuleTables() {
  const t = useSection("staff")
  const r = t.rules
  const { lang } = useI18n()
  const { can } = useStaff()
  const [version, setVersion] = useState(0)
  const [table, setTable] = useState<RuleTableId>("cost_ceilings")
  const [editing, setEditing] = useState<RuleRowOut | "new" | null>(null)
  const [history, setHistory] = useState<string | null>(null)
  const tables = useResource(`rules:tables:${version}`, () => api.admin.ruleTables())
  const rows = useResource(`rules:${table}:${version}`, () => api.admin.ruleRows(table), { isEmpty: (x) => x.rows.length === 0 })
  const changes = useResource(`rules:log:${version}`, () => api.admin.ruleVersions())
  const refresh = () => setVersion((v) => v + 1)

  return (
    <RequirePermission module="rules" action="view">
      <PageHeader title={r.title} lead={r.lead} />
      {!can("rules", "edit") && <p className="mb-4 rounded-md bg-surface-2 p-3 text-sm">{r.readOnly}</p>}
      <DataView resource={tables} skeleton={<Skeleton className="h-28 w-full" />}>
        {(list) => (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((x) => (
              <li key={x.table}>
                <button
                  type="button"
                  aria-pressed={table === x.table}
                  onClick={() => setTable(x.table)}
                  className={cn("flex min-h-20 w-full flex-col items-start gap-1 rounded-lg border bg-card p-4 text-left elev-1 hover:border-primary", table === x.table && "border-primary ring-1 ring-primary")}
                >
                  <span className="font-semibold">{r.tables[x.table]}</span>
                  <span className="text-sm text-muted-foreground">
                    {fill(r.version, { v: localDigits(x.version, lang) })} ·{" "}
                    {fill(r.rowsLine, { rows: localDigits(x.active, lang), unverified: localDigits(x.unverified, lang), demo: localDigits(x.demo, lang) })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DataView>

      <section className="mt-6" aria-labelledby="rows-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="rows-title" className="text-h2">
            {r.tables[table]}
          </h2>
          {can("rules", "create") && (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus aria-hidden="true" />
              {r.newRow}
            </Button>
          )}
        </div>
        <DataView resource={rows} skeleton={<Skeleton className="h-64 w-full" />}>
          {(res) => (
            <ul className="flex flex-col gap-3">
              {res.rows.map((row) => (
                <li key={row.rowKey} className={cn("rounded-lg border bg-card p-4 elev-1", !row.active && "opacity-70")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{row.rowKey}</span>
                    <Badge variant="neutral">v{row.version}</Badge>
                    {!row.active && <Badge variant="unverified">{r.inactive}</Badge>}
                    <span className="min-w-0 flex-1 text-sm">{rowSummary(row, lang)}</span>
                    <Button variant="ghost" size="sm" onClick={() => setHistory(row.rowKey)}>
                      <History aria-hidden="true" />
                      {t.common.history}
                    </Button>
                    {can("rules", "edit") && (
                      <Button variant="outline" size="sm" onClick={() => setEditing(row)}>
                        <Pencil aria-hidden="true" />
                        {t.common.edit}
                      </Button>
                    )}
                  </div>
                  <SourceLine source={row.source} className="mt-2" />
                </li>
              ))}
            </ul>
          )}
        </DataView>
      </section>

      <section className="mt-8" aria-labelledby="log-title">
        <h2 id="log-title" className="text-h2">
          {r.changeLog}
        </h2>
        <DataView resource={changes} skeleton={<Skeleton className="h-40 w-full" />}>
          {(log) => (
            <ol className="mt-3 divide-y rounded-lg border bg-card text-sm">
              {log.slice(0, 20).map((c) => (
                <li key={`${c.table}-${c.version}`} className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-2">
                  <span className="font-medium">{r.tables[c.table]}</span>
                  <span className="text-muted-foreground">v{c.version}</span>
                  <span className="min-w-0 flex-1">{c.note}</span>
                  <span className="text-muted-foreground">{c.changedBy}</span>
                  <span className="text-muted-foreground">{formatDateTime(c.createdAt, lang)}</span>
                </li>
              ))}
            </ol>
          )}
        </DataView>
      </section>

      <RuleEditor table={table} row={editing} onClose={() => setEditing(null)} onSaved={refresh} />
      <RuleHistory table={table} rowKey={history} onClose={() => setHistory(null)} />
      <Toaster position="top-center" />
    </RequirePermission>
  )
}

function RuleEditor({ table, row, onClose, onSaved }: { table: RuleTableId; row: RuleRowOut | "new" | null; onClose: () => void; onSaved: () => void }) {
  const t = useSection("staff")
  const r = t.rules
  const isNew = row === "new"
  const existing = row && row !== "new" ? row : null
  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl" closeLabel={t.common.close}>
        <SheetHeader className="border-b p-5">
          <SheetTitle className="text-h2">{isNew ? r.newRow : fill(r.editRow, { key: existing?.rowKey ?? "" })}</SheetTitle>
        </SheetHeader>
        {row && <RuleForm key={existing?.rowKey ?? "new"} table={table} existing={existing} onDone={() => { onSaved(); onClose() }} />}
      </SheetContent>
    </Sheet>
  )
}

function RuleForm({ table, existing, onDone }: { table: RuleTableId; existing: RuleRowOut | null; onDone: () => void }) {
  const t = useSection("staff")
  const r = t.rules
  const { can } = useStaff()
  const src = existing?.source
  const [rowKey, setRowKey] = useState(existing?.rowKey ?? "")
  const [json, setJson] = useState(JSON.stringify(existing?.data ?? {}, null, 2))
  const [nameBn, setNameBn] = useState(src?.name.bn ?? "")
  const [nameEn, setNameEn] = useState(src?.name.en ?? "")
  const [url, setUrl] = useState(src?.url ?? "")
  const [date, setDate] = useState(src?.sourceDate ?? new Date().toISOString().slice(0, 10))
  const [verified, setVerified] = useState(src?.verified ?? false)
  const [demo, setDemo] = useState(src?.demo ?? false)
  const [note, setNote] = useState(src?.note ?? "")
  const [changeNote, setChangeNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(active = existing?.active ?? true) {
    let data: Record<string, unknown>
    try {
      data = JSON.parse(json)
    } catch {
      return setError(r.invalidJson)
    }
    setBusy(true)
    setError(null)
    const body = {
      rowKey: existing ? undefined : rowKey,
      data,
      changeNote,
      active,
      source: { sourceNameBn: nameBn, sourceNameEn: nameEn, sourceUrl: url || null, sourceDate: date, verified, demo, note: note || null },
    }
    try {
      if (existing) await api.admin.updateRule(table, existing.rowKey, body)
      else await api.admin.createRule(table, body)
      toast.success(t.common.saved)
      onDone()
    } catch (e) {
      const detail = isApiError(e) ? e.detail : null
      setError(typeof detail === "string" ? detail : Array.isArray(detail) ? (detail[0] as { msg?: string })?.msg ?? t.common.failed : t.common.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      {!existing && (
        <Field id="rk" label={r.rowKey}>
          <Input id="rk" required value={rowKey} onChange={(e) => setRowKey(e.target.value)} className="font-mono" />
        </Field>
      )}
      <Field id="rj" label={r.data}>
        <Textarea id="rj" rows={10} value={json} onChange={(e) => setJson(e.target.value)} className="font-mono text-sm" spellCheck={false} />
      </Field>
      <fieldset className="flex flex-col gap-3 rounded-md border p-3">
        <legend className="px-1 text-sm font-semibold">{r.source}</legend>
        <Field id="sbn" label={r.sourceNameBn}>
          <Input id="sbn" required value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
        </Field>
        <Field id="sen" label={r.sourceNameEn}>
          <Input id="sen" required value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </Field>
        <Field id="surl" label={r.sourceUrl}>
          <Input id="surl" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        </Field>
        <Field id="sdate" label={r.sourceDate}>
          <Input id="sdate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <Checkbox id="sver" checked={verified} onCheckedChange={(v) => setVerified(!!v)} />
          <Label htmlFor="sver" className="min-h-12 flex-1 font-normal">
            {r.verified}
          </Label>
        </div>
        <div className="flex items-center gap-3">
          <Checkbox id="sdemo" checked={demo} onCheckedChange={(v) => setDemo(!!v)} />
          <Label htmlFor="sdemo" className="min-h-12 flex-1 font-normal">
            {r.demoRow}
          </Label>
        </div>
        <Field id="snote" label={r.note}>
          <Input id="snote" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </fieldset>
      <Field id="cn" label={r.changeNote}>
        <Input id="cn" required minLength={3} value={changeNote} onChange={(e) => setChangeNote(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="rounded-md border border-unverified-border bg-unverified-soft p-3 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 aria-hidden="true" className="animate-spin" />}
          {t.common.save}
        </Button>
        {existing && can("rules", "delete") && (
          <Button type="button" variant="outline" disabled={busy || changeNote.trim().length < 3} onClick={() => void save(!existing.active)}>
            <Power aria-hidden="true" />
            {existing.active ? r.deactivate : r.reactivate}
          </Button>
        )}
      </div>
    </form>
  )
}

function RuleHistory({ table, rowKey, onClose }: { table: RuleTableId; rowKey: string | null; onClose: () => void }) {
  const t = useSection("staff")
  const { lang } = useI18n()
  return (
    <Sheet open={!!rowKey} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl" closeLabel={t.common.close}>
        <SheetHeader className="border-b p-5">
          <SheetTitle className="text-h2">{fill(t.rules.historyTitle, { key: rowKey ?? "" })}</SheetTitle>
        </SheetHeader>
        {rowKey && <HistoryBody table={table} rowKey={rowKey} lang={lang} />}
      </SheetContent>
    </Sheet>
  )
}

function HistoryBody({ table, rowKey, lang }: { table: RuleTableId; rowKey: string; lang: "bn" | "en" }) {
  const t = useSection("staff").rules
  const res = useResource(`rulehist:${table}:${rowKey}`, () => api.admin.ruleHistory(table, rowKey))
  return (
    <div className="p-5">
      <DataView resource={res} skeleton={<Skeleton className="h-64 w-full" />}>
        {(versions) => (
          <ol className="flex flex-col gap-4">
            {versions.map((v) => (
              <li key={v.version} className="rounded-lg border p-3">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="neutral">v{v.version}</Badge>
                  {!v.active && <Badge variant="unverified">{t.inactive}</Badge>}
                  <span className="text-muted-foreground">
                    {t.enteredBy}: {v.enteredBy} · {formatDateTime(v.createdAt, lang)}
                  </span>
                </p>
                <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-surface-2 p-2 text-xs">{JSON.stringify(v.data, null, 2)}</pre>
                <SourceLine source={v.source} className="mt-2" />
              </li>
            ))}
          </ol>
        )}
      </DataView>
    </div>
  )
}

// ================================================================ users
export function UsersAdmin() {
  const t = useSection("staff")
  const u = t.users
  const { lang } = useI18n()
  const { me, can } = useStaff()
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(false)
  const list = useResource(`users:${version}`, () => api.admin.users())
  const refresh = () => setVersion((v) => v + 1)
  const patch = async (id: number, p: Parameters<typeof api.admin.updateUser>[1]) => {
    try {
      await api.admin.updateUser(id, p)
      toast.success(t.common.saved)
      refresh()
    } catch {
      toast.error(t.common.failed)
    }
  }

  return (
    <RequirePermission module="users" action="view">
      <PageHeader
        title={u.title}
        lead={u.lead}
        actions={
          can("users", "create") && (
            <Button size="sm" onClick={() => setAdding(true)}>
              <UserPlus aria-hidden="true" />
              {u.add}
            </Button>
          )
        }
      />
      <DataView resource={list} skeleton={<Skeleton className="h-64 w-full" />}>
        {(users) => (
          <div className="relative overflow-x-auto rounded-lg border bg-card elev-1">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="bg-surface-2 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{u.name}</th>
                  <th className="px-3 py-2 font-medium">{u.role}</th>
                  <th className="px-3 py-2 font-medium">{u.active}</th>
                  <th className="px-3 py-2 font-medium">{u.otp}</th>
                  <th className="px-3 py-2 font-medium">{u.lastLogin}</th>
                  <th className="px-3 py-2 font-medium">
                    <span className="sr-only">{u.revoke}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((x) => {
                  const self = x.id === me.user.id
                  return (
                    <tr key={x.id} className="border-t">
                      <td className="px-3 py-2">
                        <span className="block font-medium">
                          {x.displayName} {self && <Badge variant="secondary">{t.common.you}</Badge>} {x.demo && <Badge variant="neutral">{t.common.demo}</Badge>}
                        </span>
                        <span className="block break-all text-caption text-subtle-foreground">{x.email}</span>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label={`${u.role}: ${x.displayName}`}
                          value={x.role}
                          disabled={self || !can("users", "edit")}
                          onChange={(e) => void patch(x.id, { role: e.target.value as StaffRole })}
                          className="min-h-10 rounded-md border border-input bg-card px-2 text-sm pointer-coarse:min-h-12"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t.shell.roles[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <Switch aria-label={`${u.active}: ${x.displayName}`} checked={x.active} disabled={self || !can("users", "edit")} onCheckedChange={(v) => void patch(x.id, { active: v })} />
                      </td>
                      <td className="px-3 py-2">
                        <Switch aria-label={`${u.otp}: ${x.displayName}`} checked={x.otpEnabled} disabled={!can("users", "edit")} onCheckedChange={(v) => void patch(x.id, { otpEnabled: v })} />
                      </td>
                      <td className="px-3 py-2">{x.lastLoginAt ? formatDateTime(x.lastLoginAt, lang) : u.never}</td>
                      <td className="px-3 py-2">
                        {can("users", "edit") && !self && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              const r = await api.admin.revokeSessions(x.id)
                              toast.success(fill(u.revoked, { n: localDigits(r.revoked, lang) }))
                            }}
                          >
                            {u.revoke}
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </DataView>
      <AddUser open={adding} onClose={() => setAdding(false)} onCreated={refresh} />
      <Toaster position="top-center" />
    </RequirePermission>
  )
}

function AddUser({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const t = useSection("staff")
  const u = t.users
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [role, setRole] = useState<StaffRole>("officer")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent closeLabel={t.common.close}>
        <DialogTitle>{u.add}</DialogTitle>
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setError(null)
            try {
              await api.admin.createUser({ email, displayName: name, role, password })
              toast.success(u.created)
              onCreated()
              onClose()
            } catch (err) {
              setError(isApiError(err) && err.code === "invalid_input" ? t.signIn.errors.weakPassword : isApiError(err) && err.code === "conflict" ? `${email}: exists` : t.common.failed)
            }
          }}
        >
          <Field id="nu-email" label={u.email}>
            <Input id="nu-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field id="nu-name" label={u.name}>
            <Input id="nu-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id="nu-role" label={u.role}>
            <select id="nu-role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="min-h-12 rounded-md border border-input bg-card px-3">
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.shell.roles[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="nu-pw" label={u.password} hint={t.signIn.passwordRule}>
            <Input id="nu-pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <p role="alert" className="text-sm text-risk">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit">{t.common.save}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ================================================================ audit
export function AuditLogView() {
  const t = useSection("staff")
  const a = t.audit
  const { lang } = useI18n()
  const { can } = useStaff()
  const [draft, setDraft] = useState<AuditQuery>({})
  const [q, setQ] = useState<AuditQuery>({ page: 1, pageSize: 50 })
  const list = useResource(`audit:${JSON.stringify(q)}`, () => api.admin.audit(q), { isEmpty: (p) => p.total === 0 })
  const chain = useResource(`audit:chain:${JSON.stringify(q)}`, () => api.admin.auditVerify())

  return (
    <RequirePermission module="audit" action="view">
      <PageHeader
        title={a.title}
        lead={a.lead}
        actions={
          can("audit", "export") && (
            <Button asChild variant="outline" size="sm">
              <a href={api.admin.auditExportUrl(q)} download>
                <Download aria-hidden="true" />
                {a.export}
              </a>
            </Button>
          )
        }
      />
      <DataView resource={chain} skeleton={<Skeleton className="h-10 w-72" />}>
        {(c) => (
          <p className={cn("mb-4 inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm", c.intact ? "border-verified-border bg-verified-soft" : "border-risk-border bg-risk-soft")}>
            {c.intact ? <CheckCircle2 aria-hidden="true" className="size-4 text-verified-solid" /> : <ShieldAlert aria-hidden="true" className="size-4 text-risk-solid" />}
            {c.intact ? fill(a.chainOk, { n: localDigits(c.entries, lang) }) : fill(a.chainBroken, { id: String(c.brokenAt) })}
          </p>
        )}
      </DataView>
      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setQ({ ...draft, page: 1, pageSize: 50 })
        }}
      >
        <Field id="af-actor" label={a.actor}>
          <Input id="af-actor" className="min-h-10 text-sm pointer-coarse:min-h-12" value={draft.actor ?? ""} onChange={(e) => setDraft({ ...draft, actor: e.target.value })} />
        </Field>
        <Field id="af-action" label={a.action}>
          <Input id="af-action" className="min-h-10 text-sm pointer-coarse:min-h-12" placeholder="rules." value={draft.action ?? ""} onChange={(e) => setDraft({ ...draft, action: e.target.value })} />
        </Field>
        <Field id="af-from" label={a.from}>
          <Input id="af-from" type="date" className="min-h-10 text-sm pointer-coarse:min-h-12" value={draft.from ?? ""} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </Field>
        <Field id="af-to" label={a.to}>
          <Input id="af-to" type="date" className="min-h-10 text-sm pointer-coarse:min-h-12" value={draft.to ?? ""} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
        </Field>
        <Button type="submit" size="sm">
          {t.common.search}
        </Button>
      </form>
      <DataView resource={list} skeleton={<Skeleton className="h-96 w-full" />} empty={<EmptyState title={a.empty} />}>
        {(page) => {
          const pages = Math.max(1, Math.ceil(page.total / page.pageSize))
          return (
            <>
              <div className="relative overflow-x-auto rounded-lg border bg-card elev-1">
                <table className="w-full min-w-[52rem] text-left text-sm">
                  <thead className="bg-surface-2 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">{a.time}</th>
                      <th className="px-3 py-2 font-medium">{a.actor}</th>
                      <th className="px-3 py-2 font-medium">{a.action}</th>
                      <th className="px-3 py-2 font-medium">{a.entity}</th>
                      <th className="px-3 py-2 font-medium">
                        {a.before} / {a.after}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((e) => (
                      <tr key={e.id} className="border-t align-top">
                        <td className="px-3 py-2 whitespace-nowrap tabular">{formatDateTime(e.ts, lang)}</td>
                        <td className="px-3 py-2">
                          <span className="block break-all">{e.actorEmail ?? "—"}</span>
                          {e.actorRole && <span className="text-caption text-subtle-foreground">{t.shell.roles[e.actorRole as StaffRole] ?? e.actorRole}</span>}
                        </td>
                        <td className="px-3 py-2 font-mono">{e.action}</td>
                        <td className="px-3 py-2">
                          {e.entity}
                          {e.entityId && <span className="block font-mono text-caption text-subtle-foreground">{e.entityId}</span>}
                        </td>
                        <td className="px-3 py-2">
                          {(e.before != null || e.after != null) && (
                            <details>
                              <summary className="cursor-pointer text-primary">JSON</summary>
                              <div className="mt-1 grid gap-1">
                                {e.before != null && <pre className="max-h-40 max-w-md overflow-auto rounded bg-surface-2 p-2 text-xs">{JSON.stringify(e.before, null, 1)}</pre>}
                                {e.after != null && <pre className="max-h-40 max-w-md overflow-auto rounded bg-surface-2 p-2 text-xs">{JSON.stringify(e.after, null, 1)}</pre>}
                              </div>
                            </details>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav className="mt-3 flex items-center justify-end gap-2" aria-label={fill(t.common.pageOf, { p: localDigits(page.page, lang), n: localDigits(pages, lang) })}>
                <Button variant="outline" size="icon-sm" aria-label={t.common.prev} disabled={page.page <= 1} onClick={() => setQ((s) => ({ ...s, page: (s.page ?? 1) - 1 }))}>
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <span className="text-sm">{fill(t.common.pageOf, { p: localDigits(page.page, lang), n: localDigits(pages, lang) })}</span>
                <Button variant="outline" size="icon-sm" aria-label={t.common.next} disabled={page.page >= pages} onClick={() => setQ((s) => ({ ...s, page: (s.page ?? 1) + 1 }))}>
                  <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            </>
          )
        }}
      </DataView>
    </RequirePermission>
  )
}

// ================================================================ permissions + settings
export function PermissionsView() {
  const t = useSection("staff")
  const p = t.permissions
  const [role, setRole] = useState<StaffRole>("officer")
  const data = useResource("permissions", () => api.admin.permissions())
  return (
    <RequirePermission module="permissions" action="view">
      <PageHeader title={p.title} lead={p.lead} />
      <div role="group" aria-label={t.users.role} className="mb-4 inline-flex flex-wrap rounded-md border bg-card p-1">
        {ROLES.map((r) => (
          <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} className="min-h-9 rounded-sm px-3 text-sm font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground pointer-coarse:min-h-12">
            {t.shell.roles[r]}
          </button>
        ))}
      </div>
      <DataView resource={data} skeleton={<Skeleton className="h-96 w-full" />}>
        {(m) => (
          <>
            <p className="mb-3 text-sm text-muted-foreground">{m.roles[role]}</p>
            <div className="relative overflow-x-auto rounded-lg border bg-card elev-1">
              <table className="w-full min-w-[44rem] text-sm">
                <thead className="bg-surface-2 text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-medium">{p.module}</th>
                    {m.actions.map((a) => (
                      <th key={a} scope="col" className="px-2 py-2 font-medium">
                        {(p.actions as Record<string, string>)[a] ?? a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.modules.map((mod) => (
                    <tr key={mod} className="border-t">
                      <th scope="row" className="px-3 py-2 text-left font-medium">
                        {(p.modules as Record<string, string>)[mod] ?? mod}
                      </th>
                      {m.actions.map((a) => {
                        const ok = m.matrix[role]?.[mod]?.includes(a)
                        return (
                          <td key={a} className="px-2 py-2 text-center">
                            {ok ? <Check aria-label={p.allowed} className="mx-auto size-4 text-verified-solid" /> : <X aria-label={p.denied} className="mx-auto size-4 text-border-strong" />}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DataView>
    </RequirePermission>
  )
}

export function SettingsView() {
  const t = useSection("staff")
  const s = t.settings
  const { can } = useStaff()
  const data = useResource("settings", () => api.admin.settings())
  return (
    <RequirePermission module="settings" action="view">
      <PageHeader title={s.title} />
      <DataView resource={data} skeleton={<Skeleton className="h-48 w-full max-w-xl" />}>
        {(v) => <SettingsForm initial={v} editable={can("settings", "configure")} />}
      </DataView>
      <Toaster position="top-center" />
    </RequirePermission>
  )
}

function SettingsForm({ initial, editable }: { initial: { retention_days: number; otp_required: boolean }; editable: boolean }) {
  const t = useSection("staff")
  const s = t.settings
  const [days, setDays] = useState(initial.retention_days)
  const [otp, setOtp] = useState(initial.otp_required)
  return (
    <form
      className="flex max-w-xl flex-col gap-5 rounded-lg border bg-card p-5 elev-1"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await api.admin.putSettings({ retentionDays: days, otpRequired: otp })
          toast.success(t.common.saved)
        } catch {
          toast.error(t.common.failed)
        }
      }}
    >
      <Field id="ret" label={s.retention} hint={s.retentionHint}>
        <div className="flex items-center gap-2">
          <Input id="ret" type="number" min={1} max={365} disabled={!editable} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-28" />
          <span className="text-sm">{s.days}</span>
        </div>
      </Field>
      <div className="flex items-center gap-3">
        <Switch id="otp" checked={otp} disabled={!editable} onCheckedChange={setOtp} />
        <Label htmlFor="otp" className="min-h-12 flex-1 font-normal">
          {s.otp}
        </Label>
      </div>
      {editable && (
        <Button type="submit" className="self-start">
          {t.common.save}
        </Button>
      )}
    </form>
  )
}
