"use client"

import { KeyRound, Loader2, LogIn } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, isApiError, type LoginResult } from "@/lib/api"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

const DEMO = [
  { role: "officer", email: "officer@demo.jachaipath.test", password: "Meghna-River-2026" },
  { role: "reviewer", email: "reviewer@demo.jachaipath.test", password: "Padma-River-2026" },
  { role: "data_admin", email: "data@demo.jachaipath.test", password: "Jamuna-River-2026" },
  { role: "super_admin", email: "admin@demo.jachaipath.test", password: "Karnaphuli-River-2026" },
] as const

function Field({ id, label, ...rest }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...rest} />
    </div>
  )
}

export function SignIn({ demoMode }: { demoMode: boolean }) {
  const t = useSection("staff")
  const s = t.signIn
  const { lang } = useI18n()
  const router = useRouter()
  const next = useSearchParams().get("next")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [challenge, setChallenge] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const go = () => router.replace(next && next.startsWith(`/${lang}/`) ? next : `/${lang}/officer`)

  function handle(r: LoginResult) {
    if (r.otpRequired) setChallenge(r.challengeId)
    else go()
  }
  function fail(e: unknown, codeStep = false) {
    if (isApiError(e) && e.code === "rate_limited") setError(s.errors.rateLimited)
    else if (isApiError(e) && e.code === "unauthorized") setError(codeStep ? s.errors.invalidCode : s.errors.invalid)
    else setError(s.errors.failed)
  }

  async function login(e?: React.FormEvent, creds?: { email: string; password: string }) {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      handle(await api.staff.login(creds?.email ?? email, creds?.password ?? password))
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">{s.title}</h1>
        <p className="mt-1 text-body text-muted-foreground">{s.lead}</p>
      </div>
      {challenge ? (
        <form
          method="post"
          className="flex flex-col gap-4 rounded-xl border bg-card p-5 elev-1"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            try {
              handle(await api.staff.otp(challenge, code))
            } catch (err) {
              fail(err, true)
            } finally {
              setBusy(false)
            }
          }}
        >
          <h2 className="text-h3">{s.otpTitle}</h2>
          <Field id="otp" label={s.otpLabel} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          {demoMode && <p className="text-sm text-muted-foreground">{s.devOutbox}</p>}
          <Button type="submit" size="lg" disabled={busy}>
            {busy && <Loader2 aria-hidden="true" className="animate-spin" />}
            {s.verify}
          </Button>
        </form>
      ) : (
        <form method="post" className="flex flex-col gap-4 rounded-xl border bg-card p-5 elev-1" onSubmit={(e) => void login(e)}>
          <Field id="email" label={s.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field id="password" label={s.password} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : <LogIn aria-hidden="true" />}
            {s.submit}
          </Button>
          <Link href={`/${lang}/staff/reset`} className="inline-flex min-h-12 items-center self-start text-base text-primary underline underline-offset-4">
            {s.forgot}
          </Link>
        </form>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-unverified-border bg-unverified-soft px-4 py-3 text-body">
          {error}
        </p>
      )}

      {demoMode && !challenge && (
        <section aria-labelledby="demo-title" className="rounded-xl border border-dashed bg-surface-2 p-5">
          <h2 id="demo-title" className="text-h3">
            {s.demoAccounts}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{s.demoAccountsLead}</p>
          <ul className="mt-4 flex flex-col gap-3">
            {DEMO.map((d) => (
              <li key={d.role} className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.shell.roles[d.role]}</p>
                  <p className="break-all font-mono text-sm text-muted-foreground">{d.email}</p>
                  <p className="font-mono text-sm text-muted-foreground">{d.password}</p>
                </div>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void login(undefined, d)}>
                  <KeyRound aria-hidden="true" />
                  {s.useAccount}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export function ResetPassword({ demoMode }: { demoMode: boolean }) {
  const s = useSection("staff").signIn
  const { lang } = useI18n()
  const params = useSearchParams()
  const [email, setEmail] = useState("")
  const [challenge, setChallenge] = useState<string | null>(params.get("challenge"))
  const [code, setCode] = useState("")
  const [pw, setPw] = useState("")
  const [state, setState] = useState<"idle" | "sent" | "done">(params.get("challenge") ? "sent" : "idle")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">{s.resetTitle}</h1>
        <p className="mt-1 text-body text-muted-foreground">{s.resetLead}</p>
      </div>
      {state === "done" ? (
        <p role="status" className="rounded-lg border border-verified-border bg-verified-soft p-4 text-body">
          {s.resetDone}
        </p>
      ) : state === "idle" ? (
        <form
          method="post"
          className="flex flex-col gap-4 rounded-xl border bg-card p-5 elev-1"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const r = await api.staff.resetRequest(email)
              setChallenge(r.challengeId)
              setState("sent")
            } catch (err) {
              setError(isApiError(err) && err.code === "rate_limited" ? s.errors.rateLimited : s.errors.failed)
            } finally {
              setBusy(false)
            }
          }}
        >
          <Field id="r-email" label={s.email} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="lg" disabled={busy}>
            {s.sendCode}
          </Button>
        </form>
      ) : (
        <form
          method="post"
          className="flex flex-col gap-4 rounded-xl border bg-card p-5 elev-1"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            try {
              await api.staff.resetConfirm(challenge ?? "", code, pw)
              setState("done")
            } catch (err) {
              setError(isApiError(err) && err.code === "invalid_input" && (err.detail as { password?: unknown })?.password ? s.errors.weakPassword : s.errors.invalidCode)
            } finally {
              setBusy(false)
            }
          }}
        >
          <p role="status" className="text-body">{s.codeSent}</p>
          {demoMode && <p className="text-sm text-muted-foreground">{s.devOutbox}</p>}
          <Field id="r-code" label={s.otpLabel} inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
          <Field id="r-pw" label={s.newPassword} type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} aria-describedby="pw-rule" />
          <p id="pw-rule" className="text-sm text-muted-foreground">{s.passwordRule}</p>
          <Button type="submit" size="lg" disabled={busy}>
            {s.resetSubmit}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-unverified-border bg-unverified-soft px-4 py-3 text-body">
          {error}
        </p>
      )}
      <Link href={`/${lang}/staff/sign-in`} className="inline-flex min-h-12 items-center self-start text-base text-primary underline underline-offset-4">
        {s.backToSignIn}
      </Link>
    </div>
  )
}
