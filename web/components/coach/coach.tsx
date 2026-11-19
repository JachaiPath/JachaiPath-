"use client"

import { ArrowRight, CircleCheck, Mic, RotateCw, Square, TriangleAlert, Volume2 } from "lucide-react"
import Link from "next/link"
import { use, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { DataView } from "@/components/data-state/data-view"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useResource } from "@/hooks/use-resource"
import { useSpeech } from "@/hooks/use-speech"
import { api, type CoachTrade } from "@/lib/api"
import { localDigits } from "@/lib/format"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { cn } from "@/lib/utils"

const KEY = (trade: string) => `jp:coach:${trade}`
const WINDOW = 10
const EVENT = "jp:coach-change"

function readHistory(trade: string): boolean[] {
  try {
    return JSON.parse(localStorage.getItem(KEY(trade)) ?? "[]") as boolean[]
  } catch {
    return []
  }
}
function pushHistory(trade: string, ok: boolean) {
  try {
    localStorage.setItem(KEY(trade), JSON.stringify([...readHistory(trade), ok].slice(-50)))
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}
function useHistory(trade: string): boolean[] {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb)
      window.addEventListener("storage", cb)
      return () => {
        window.removeEventListener(EVENT, cb)
        window.removeEventListener("storage", cb)
      }
    },
    () => {
      try {
        return localStorage.getItem(KEY(trade)) ?? "[]"
      } catch {
        return "[]"
      }
    },
    () => "[]"
  )
  return JSON.parse(raw) as boolean[]
}

/** Readiness = share correct in the last 10 answers; a meter on a same-hue track. */
export function ReadinessMeter({ trade }: { trade: string }) {
  const t = useSection("coach")
  const { lang } = useI18n()
  const recent = useHistory(trade).slice(-WINDOW)
  const pct = recent.length ? Math.round((recent.filter(Boolean).length / recent.length) * 100) : 0
  const level = !recent.length ? "none" : pct >= 80 ? "high" : pct >= 50 ? "mid" : "low"
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body font-semibold">{t.readiness}</span>
        <span className="text-h3">{recent.length ? `${localDigits(pct, lang)}%` : "—"}</span>
      </div>
      <div
        role="meter"
        aria-label={t.readiness}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}% · ${t.levels[level]}`}
        className="h-3 overflow-hidden rounded-full bg-primary-soft"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-standard" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-body">{t.levels[level]}</p>
      {recent.length > 0 && (
        <p className="text-caption text-subtle-foreground">{fill(t.readinessBasis, { n: localDigits(recent.length, lang) })}</p>
      )}
    </div>
  )
}

export function CoachHome() {
  const t = useSection("coach")
  const { lang } = useI18n()
  const trades = useResource("coach:trades", () => api.coachTrades(), { isEmpty: (d) => d.length === 0 })
  return (
    <DataView resource={trades} skeleton={<Skeleton className="h-56 w-full rounded-xl" />}>
      {(list) => (
        <div className="flex flex-col gap-4">
          <h2 className="text-h2">{t.pickTrade}</h2>
          {list.map((tr) => (
            <article key={tr.id} className="flex flex-col gap-4 rounded-xl border bg-card p-5 elev-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-h2">{tr.name[lang]}</h3>
                <Badge variant="neutral">{t.unofficial}</Badge>
              </div>
              <p className="text-body text-muted-foreground">
                {tr.test[lang]} · {fill(t.questions, { n: localDigits(tr.questionCount, lang) })}
              </p>
              <ReadinessMeter trade={tr.id} />
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link href={`/${lang}/coach/${tr.id}`}>
                  {t.start}
                  <ArrowRight aria-hidden="true" className="size-5" />
                </Link>
              </Button>
              <p className="text-caption text-subtle-foreground">{tr.disclaimer[lang]}</p>
            </article>
          ))}
        </div>
      )}
    </DataView>
  )
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

function recognizer(lang: "bn" | "en"): SpeechRecognitionLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Ctor) return null
  const r = new Ctor()
  r.lang = lang === "bn" ? "bn-BD" : "en-GB"
  r.interimResults = false
  r.maxAlternatives = 3
  return r
}

function bestOption(heard: string, options: string[]): number {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").trim()
  const h = norm(heard)
  let best = -1
  let score = 0
  options.forEach((o, i) => {
    const words = norm(o).split(/\s+/).filter((w) => w.length > 1)
    const hit = words.filter((w) => h.includes(w)).length / Math.max(words.length, 1)
    if (hit > score) {
      score = hit
      best = i
    }
  })
  return score >= 0.5 ? best : -1
}

export function CoachSession({ params }: { params: Promise<{ trade: string }> }) {
  const { trade: tradeId } = use(params)
  const trade = useResource(`coach:${tradeId}`, () => api.coachTrade(tradeId))
  return (
    <DataView resource={trade} skeleton={<Skeleton className="h-96 w-full rounded-xl" />}>
      {(tr) => <Session trade={tr} />}
    </DataView>
  )
}

function Session({ trade }: { trade: CoachTrade }) {
  const t = useSection("coach")
  const { lang } = useI18n()
  const speech = useSpeech(lang)
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const [heard, setHeard] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const q = trade.questions[index]
  const total = trade.questions.length

  useEffect(() => {
    if (chosen !== null) feedbackRef.current?.focus()
  }, [chosen])

  function choose(i: number) {
    if (chosen !== null) return
    setChosen(i)
    const ok = i === q.answer
    if (ok) setScore((s) => s + 1)
    pushHistory(trade.id, ok)
  }

  function readAloud() {
    if (speech.speaking) return speech.stop()
    const text = `${q.prompt[lang]} ${q.options.map((o, i) => `${localDigits(i + 1, lang)}. ${o[lang]}`).join(". ")}`
    const url = `/api/v1/coach/trades/${encodeURIComponent(trade.id)}/questions/${encodeURIComponent(q.id)}/audio?lang=${lang}`
    void speech.play(url, text).then((ok) => setVoiceNote(ok ? null : t.noVoice))
  }

  function answerByVoice() {
    const r = recognizer(lang)
    if (!r) return setVoiceNote(t.voiceUnavailable)
    setVoiceNote(null)
    setListening(true)
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? ""
      setHeard(said)
      const i = bestOption(said, q.options.map((o) => o[lang]))
      if (i >= 0) choose(i)
      else setVoiceNote(t.notMatched)
    }
    r.onerror = () => setVoiceNote(t.notMatched)
    r.onend = () => setListening(false)
    r.start()
  }

  function next() {
    speech.stop()
    setChosen(null)
    setHeard(null)
    setVoiceNote(null)
    if (index + 1 >= total) setDone(true)
    else setIndex(index + 1)
  }

  if (done) {
    return (
      <section className="flex flex-col gap-5 rounded-xl border bg-card p-5 elev-1" aria-live="polite">
        <h2 className="text-h1">{fill(t.summary, { correct: localDigits(score, lang), n: localDigits(total, lang) })}</h2>
        <ReadinessMeter trade={trade.id} />
        <Button
          size="lg"
          className="w-full sm:w-auto"
          onClick={() => {
            setIndex(0)
            setScore(0)
            setDone(false)
          }}
        >
          <RotateCw aria-hidden="true" />
          {t.again}
        </Button>
        <p className="text-caption text-subtle-foreground">{t.note}</p>
      </section>
    )
  }

  const correct = chosen !== null && chosen === q.answer
  return (
    <section className="flex flex-col gap-5" aria-labelledby="q-title">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-body font-semibold text-muted-foreground">
          {fill(t.progress, { i: localDigits(index + 1, lang), n: localDigits(total, lang) })}
        </span>
        <Badge variant="neutral">{t.unofficial}</Badge>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-primary-soft" aria-hidden="true">
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${((index + (chosen !== null ? 1 : 0)) / total) * 100}%` }} />
      </div>
      <div className="rounded-xl border bg-card p-5 elev-1">
        <h2 id="q-title" className="text-h2">
          {q.prompt[lang]}
        </h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" variant="secondary" onClick={readAloud}>
            {speech.speaking ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" className="size-6" />}
            {speech.speaking ? t.stop : t.listen}
          </Button>
          <Button size="lg" variant="outline" onClick={answerByVoice} disabled={chosen !== null || listening}>
            <Mic aria-hidden="true" className={cn("size-5", listening && "text-risk-solid")} />
            {listening ? t.listening : t.speak}
          </Button>
        </div>
        <div role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">
          {heard && fill(t.heard, { text: heard })} {voiceNote}
        </div>
      </div>

      <fieldset>
        <legend className="mb-3 text-body-lg font-semibold">{t.chooseAnswer}</legend>
        <ul className="flex flex-col gap-3">
          {q.options.map((o, i) => {
            const isAnswer = i === q.answer
            const picked = chosen === i
            return (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={picked}
                  disabled={chosen !== null}
                  onClick={() => choose(i)}
                  className={cn(
                    "flex min-h-16 w-full items-center gap-4 rounded-lg border-2 bg-card px-4 py-3 text-left text-body-lg transition-colors",
                    chosen === null && "border-border hover:border-primary hover:bg-primary-soft/40",
                    chosen !== null && isAnswer && "border-verified-solid bg-verified-soft",
                    chosen !== null && picked && !isAnswer && "border-risk-solid bg-risk-soft",
                    chosen !== null && !isAnswer && !picked && "border-border opacity-70"
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-semibold">
                    {localDigits(i + 1, lang)}
                  </span>
                  <span className="flex-1">{o[lang]}</span>
                  {chosen !== null && isAnswer && <CircleCheck aria-hidden="true" className="size-6 text-verified-solid" />}
                  {chosen !== null && picked && !isAnswer && <TriangleAlert aria-hidden="true" className="size-6 text-risk-solid" />}
                </button>
              </li>
            )
          })}
        </ul>
      </fieldset>

      {chosen !== null && (
        <div ref={feedbackRef} tabIndex={-1} role="status" className={cn("rounded-xl border-2 p-5", correct ? "border-verified-border bg-verified-soft" : "border-risk-border bg-risk-soft")}>
          <p className={cn("text-h3", correct ? "text-verified" : "text-risk")}>
            {correct ? t.correct : fill(t.wrong, { answer: q.options[q.answer][lang] })}
          </p>
          <p className="mt-2 text-body-lg">{q.explain[lang]}</p>
          <Button size="lg" className="mt-4 w-full sm:w-auto" onClick={next}>
            {index + 1 >= total ? t.finish : t.next}
            <ArrowRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      )}
    </section>
  )
}
