"use client"

import { ArrowLeft, RotateCw, SearchX } from "lucide-react"
import Link from "next/link"
import { use, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { api, isApiError, type CheckStatus } from "@/lib/api"
import { cacheResult, cachedResult, forgetCheck } from "@/lib/client-store"
import { recordCheck } from "@/lib/history"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { ProcessingSteps, stepVisual } from "./processing-steps"
import { DeleteCheck } from "./delete-check"
import { VerdictView } from "./verdict-view"

const POLL_MS = 1500
const POLL_CAP_MS = 60_000 // then a friendly "taking longer" message with a retry

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function CheckView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const t = useSection("check")
  const { lang } = useI18n()
  const [status, setStatus] = useState<CheckStatus | null>(null)
  const [problem, setProblem] = useState<"not_found" | "error" | "delayed" | "bad_response" | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [shown, setShown] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [announce, setAnnounce] = useState("")
  const instant = useRef<boolean | null>(null)

  // Poll until the check is finished.
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const stopPollingAt = Date.now() + POLL_CAP_MS
    let failures = 0
    const tick = async () => {
      try {
        const s = await api.getCheck(id)
        if (!alive) return
        failures = 0
        if (instant.current === null) instant.current = s.status === "done"
        setStatus(s)
        setProblem(null)
        if (s.status === "done") {
          cacheResult(s)
          recordCheck(s, lang)
          return
        }
        if (s.status === "failed") return
        if (Date.now() >= stopPollingAt) {
          setProblem("delayed")
          return
        }
        timer = setTimeout(tick, POLL_MS)
      } catch (e) {
        if (!alive) return
        if (isApiError(e) && e.code === "bad_response") {
          // never show a verdict built from data we could not check
          setProblem("bad_response")
          return
        }
        if (isApiError(e) && e.code === "not_found") {
          if (e.detail === "not_found") forgetCheck(id)
          setProblem("not_found")
          return
        }
        const cached = cachedResult(id)
        if (cached) {
          instant.current = true
          setStatus(cached)
          setFromCache(true)
          return
        }
        failures += 1
        if (failures >= 4) setProblem("error")
        else timer = setTimeout(tick, 1500 * failures)
      }
    }
    void tick()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [id, attempt, lang])

  // Reveal finished steps one at a time, so the worker can follow along.
  useEffect(() => {
    if (!status) return
    if (instant.current) {
      setShown(status.steps.length)
      setRevealed(true)
      return
    }
    const finished = status.steps.findIndex((s) => s.status === "pending" || s.status === "running")
    const doneCount = finished === -1 ? status.steps.length : finished
    if (shown < doneCount) {
      const gap = prefersReducedMotion() ? 0 : 450
      const timer = setTimeout(() => {
        const step = status.steps[shown]
        const v = stepVisual(step, shown, shown + 1)
        setAnnounce(fill(t.steps.announce, { step: t.steps[step.id], status: v === "skipped" ? t.steps.status.skipped : t.steps.status[v] }))
        setShown((n) => n + 1)
      }, gap)
      return () => clearTimeout(timer)
    }
    if (status.status === "done" && shown >= status.steps.length && !revealed) {
      const timer = setTimeout(() => setRevealed(true), prefersReducedMotion() ? 0 : 350)
      return () => clearTimeout(timer)
    }
  }, [status, shown, revealed, t])

  if (problem === "not_found") {
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        <SearchX aria-hidden="true" className="size-10 text-muted-foreground" />
        <h1 className="text-h1">{t.verdict.notFoundTitle}</h1>
        <p className="text-body-lg text-muted-foreground">{t.verdict.notFoundBody}</p>
        <Button asChild size="lg">
          <Link href={`/${lang}/check`}>{t.verdict.actions.newCheck}</Link>
        </Button>
      </div>
    )
  }
  if (problem === "error" || problem === "delayed" || problem === "bad_response" || status?.status === "failed") {
    const title = problem === "delayed" ? t.steps.delayedTitle : problem === "bad_response" ? t.steps.badResponseTitle : t.steps.failedTitle
    const body = problem === "delayed" ? t.steps.delayedBody : problem === "bad_response" ? t.steps.badResponseBody : t.steps.failedBody
    return (
      <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border border-unverified-border bg-unverified-soft p-5">
        <h1 className="text-h2">{title}</h1>
        <p className="text-body-lg">{body}</p>
        <div className="flex flex-wrap gap-3">
          {problem && (
            <Button variant="outline" onClick={() => setAttempt((a) => a + 1)}>
              <RotateCw aria-hidden="true" />
              {t.steps.tryAgain}
            </Button>
          )}
          <Button asChild>
            <Link href={`/${lang}/check`}>{t.verdict.actions.newCheck}</Link>
          </Button>
        </div>
        <DeleteCheck id={id} requiresToken={status?.requiresDeleteToken ?? true} />
      </div>
    )
  }
  if (!status) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-9 w-2/3" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    )
  }

  if (revealed && status.status === "done" && status.evidence) {
    return <VerdictView status={status} fromCache={fromCache} />
  }

  return (
    <section aria-labelledby="steps-title" className="mx-auto max-w-2xl">
      <Link href={`/${lang}/check`} className="mb-3 inline-flex min-h-12 items-center gap-2 text-base text-primary underline underline-offset-4">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.complaint.backToCheck}
      </Link>
      <h1 id="steps-title" className="text-h1">
        {t.steps.title}
      </h1>
      <p className="mt-1 text-body-lg text-muted-foreground">{t.steps.lead}</p>
      <div className="mt-6 rounded-xl border bg-card p-2 elev-1">
        <ProcessingSteps steps={status.steps} shown={shown} />
      </div>
      <DeleteCheck id={id} requiresToken={status.requiresDeleteToken} />
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
    </section>
  )
}
