"use client"

import { Camera, ClipboardPaste, FileText, ImageIcon, Loader2, PenLine, RotateCw, ShieldAlert, ShieldCheck, Upload, X } from "lucide-react"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { api, isApiError } from "@/lib/api"
import { giveConsent, hasConsent, rememberOwner, savePreview } from "@/lib/client-store"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"
import { MAX_UPLOAD_MB, validateFile } from "@/lib/file-validation"
import { compressImage, formatBytes } from "@/lib/image"
import { localDigits } from "@/lib/format"
import { sampleOffers } from "@/lib/samples"
import { cn } from "@/lib/utils"

// Loaded only when "Enter details" is tapped, so its validation code (zod) stays off the first load.
const ManualEntryForm = dynamic(() => import("./manual-entry").then((m) => m.ManualEntryForm), {
  loading: () => <div className="min-h-[36rem] rounded-xl border bg-card elev-1" aria-hidden="true" />,
})

const MAX_MB = MAX_UPLOAD_MB
const RETENTION_DAYS = 30

type Picked =
  | { kind: "image"; blob: Blob; name: string; dataUrl: string; note: string | null }
  | { kind: "pdf"; blob: Blob; name: string }
  | { kind: "text"; text: string }

export function UploadFlow() {
  const t = useSection("check")
  const { lang } = useI18n()
  const router = useRouter()
  const params = useSearchParams()
  const sampleId = params.get("sample")
  const sample = sampleOffers.find((s) => s.id === sampleId)

  const [consented, setConsented] = useState<boolean | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [pasting, setPasting] = useState(false)
  const [manual, setManual] = useState(false)
  const [text, setText] = useState("")
  const [keepPreview, setKeepPreview] = useState(false)
  const [keep, setKeep] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const pdfRef = useRef<HTMLInputElement>(null)
  const started = useRef(false)
  const lastSubmit = useRef<(() => void) | null>(null)

  useEffect(() => {
    // consent lives in this phone's storage, only readable after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConsented(hasConsent())
  }, [])

  const explain = (e: unknown) => {
    if (isApiError(e)) {
      if (e.code === "rate_limited") return t.upload.errors.rateLimited
      if (e.code === "offline") return t.upload.errors.offline
      if (e.code === "too_large") return fill(t.upload.errors.tooLarge, { max: localDigits(MAX_MB, lang) })
      if (e.code === "invalid_input") return t.upload.errors.unsupported
      if (e.code === "bad_response") return t.upload.errors.badResponse
    }
    return t.upload.errors.failed // network, timeout, 5xx
  }

  async function submit(input: Parameters<typeof api.startCheck>[0], preview: Parameters<typeof savePreview>[1]) {
    // Kept so "Try again" resends exactly the same input; nothing the worker entered is lost.
    lastSubmit.current = () => void submit(input, preview)
    setBusy(true)
    setError(null)
    try {
      const { checkId, deleteToken } = await api.startCheck(input)
      if (deleteToken) rememberOwner(checkId, deleteToken)
      if (keepPreview || preview.kind === "sample") savePreview(checkId, preview)
      router.push(`/${lang}/check/${checkId}`)
    } catch (e) {
      setError(explain(e))
      setBusy(false)
      started.current = false
    }
  }

  // Tapping a sample on the home page starts the check straight away.
  useEffect(() => {
    if (!sample || !consented || started.current) return
    started.current = true
    void submit(
      { sampleId: sample.id, keepImage: false, locale: lang, consent: true },
      { kind: "sample", url: sample.imageUrl }
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample, consented])

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setPasting(false)
    setManual(false)
    lastSubmit.current = null
    const checked = validateFile(file)
    if (!checked.ok) {
      return setError(checked.error === "too_large" ? fill(t.upload.errors.tooLarge, { max: localDigits(MAX_MB, lang) }) : t.upload.errors.unsupported)
    }
    if (checked.kind === "pdf") {
      setPicked({ kind: "pdf", blob: file, name: file.name })
      return
    }
    try {
      const c = await compressImage(file)
      if (c.bytes > MAX_MB * 1024 * 1024) return setError(fill(t.upload.errors.tooLarge, { max: localDigits(MAX_MB, lang) }))
      const note =
        c.bytes < c.originalBytes
          ? fill(t.upload.compressed, { from: formatBytes(c.originalBytes, lang), to: formatBytes(c.bytes, lang) })
          : null
      setPicked({ kind: "image", blob: c.blob, name: "offer.jpg", dataUrl: c.dataUrl, note })
    } catch {
      setError(t.upload.errors.unsupported)
    }
  }

  function start() {
    if (!picked) return
    if (picked.kind === "text") {
      if (!picked.text.trim()) return setError(t.upload.errors.empty)
      return submit({ text: picked.text, keepImage: false, locale: lang, consent: true }, { kind: "text", text: picked.text.slice(0, 4000) })
    }
    return submit(
      { file: picked.blob, fileName: picked.name, keepImage: keep, locale: lang, consent: true },
      picked.kind === "image" ? { kind: "image", dataUrl: picked.dataUrl } : { kind: "pdf", name: picked.name }
    )
  }

  function choose(kind: "camera" | "gallery" | "pdf" | "paste" | "manual") {
    if (kind === "paste" || kind === "manual") {
      setPicked(null)
      setPasting(kind === "paste")
      setManual(kind === "manual")
      setError(null)
      lastSubmit.current = null
      return
    }
    const input = { camera: cameraRef, gallery: galleryRef, pdf: pdfRef }[kind].current
    input?.click()
  }

  if (consented === null) return <div className="min-h-64" aria-hidden="true" />

  if (!consented) {
    return (
      <section aria-labelledby="consent-title" className="rounded-xl border bg-card p-5 elev-1 md:p-7">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <ShieldCheck aria-hidden="true" className="size-6" />
        </span>
        <h2 id="consent-title" className="mt-4 text-h2">
          {t.consent.title}
        </h2>
        <ul className="mt-4 flex flex-col gap-3">
          {t.consent.points.map((p) => (
            <li key={p} className="flex gap-3 text-body-lg">
              <span aria-hidden="true" className="mt-3 size-2 shrink-0 rounded-full bg-primary" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            size="lg"
            className="w-full sm:w-auto"
            onClick={() => {
              giveConsent()
              setConsented(true)
            }}
          >
            {t.consent.accept}
          </Button>
          <Link href={`/${lang}/about`} className="inline-flex min-h-12 items-center justify-center px-2 text-base text-primary underline underline-offset-4">
            {t.consent.more}
          </Link>
        </div>
      </section>
    )
  }

  if (sample && (busy || !error)) {
    return (
      <div className="flex flex-col items-center gap-5 rounded-xl border bg-card p-6 text-center elev-1" role="status">
        <span className="relative block aspect-[4/5] w-40 overflow-hidden rounded-md border">
          <Image src={sample.imageUrl} alt={sample.imageAlt[lang]} fill sizes="160px" className="object-cover object-top" />
        </span>
        <p className="flex items-center gap-2 text-body-lg">
          <Loader2 aria-hidden="true" className="size-5 animate-spin text-primary motion-reduce:animate-none" />
          {t.upload.startingSample}
        </p>
      </div>
    )
  }

  const tiles = [
    { key: "camera", icon: Camera, label: t.upload.camera },
    { key: "gallery", icon: ImageIcon, label: t.upload.gallery },
    { key: "pdf", icon: FileText, label: t.upload.pdf },
    { key: "paste", icon: ClipboardPaste, label: t.upload.paste },
    { key: "manual", icon: PenLine, label: t.upload.manual },
  ] as const

  return (
    <div className="flex flex-col gap-5">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void onFile(e.target.files?.[0])} />
      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void onFile(e.target.files?.[0])} />
      <input ref={pdfRef} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void onFile(e.target.files?.[0])} />

      {!picked && !pasting && !manual && (
        <p className="flex items-start gap-3 rounded-lg border border-unverified-border bg-unverified-soft px-4 py-3 text-body text-foreground">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-unverified" />
          {t.upload.noIds}
        </p>
      )}

      {!picked && !pasting && !manual && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void onFile(e.dataTransfer.files?.[0])
          }}
          className={cn("rounded-xl border-2 border-dashed border-transparent p-0 transition-colors md:border-border-strong md:p-5", dragging && "border-primary bg-primary-soft md:border-primary")}
        >
          <ul className="grid grid-cols-2 gap-3">
            {tiles.map((tile) => (
              <li key={tile.key} className={cn(tile.key === "manual" && "col-span-2")}>
                <button
                  type="button"
                  onClick={() => choose(tile.key)}
                  className="flex min-h-32 w-full flex-col items-center justify-center gap-3 rounded-lg border bg-card p-4 text-center elev-1 transition-colors hover:border-primary hover:bg-primary-soft/40"
                >
                  <span className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                    <tile.icon aria-hidden="true" className="size-7" />
                  </span>
                  <span className="text-body-lg font-semibold">{tile.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-4 hidden items-center justify-center gap-2 text-body text-muted-foreground md:flex">
            <Upload aria-hidden="true" className="size-5" />
            {t.upload.dropHere}
          </p>
        </div>
      )}

      {manual && (
        <ManualEntryForm
          busy={busy}
          onCancel={() => setManual(false)}
          onSubmit={(manualText) =>
            void submit({ text: manualText, keepImage: false, locale: lang, consent: true }, { kind: "text", text: manualText })
          }
        />
      )}

      {(pasting || picked) && (
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" checked={keepPreview} onChange={(e) => setKeepPreview(e.target.checked)} />
          {t.upload.keepPreview}
        </label>
      )}

      {pasting && !picked && (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 elev-1">
          <Label htmlFor="paste-text" className="text-body-lg">
            {t.upload.pasteLabel}
          </Label>
          <Textarea
            id="paste-text"
            rows={7}
            value={text}
            maxLength={8000}
            placeholder={t.upload.pastePlaceholder}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              size="lg"
              className="w-full sm:w-auto"
              disabled={busy}
              onClick={() =>
                text.trim()
                  ? void submit({ text, keepImage: false, locale: lang, consent: true }, { kind: "text", text: text.slice(0, 4000) })
                  : setError(t.upload.errors.empty)
              }
            >
              {busy ? <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : null}
              {busy ? t.upload.sending : t.upload.start}
            </Button>
            <Button variant="ghost" size="lg" onClick={() => setPasting(false)}>
              {t.upload.change}
            </Button>
          </div>
        </div>
      )}

      {picked && (
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 elev-1 md:p-5">
          <div className="flex items-start gap-4">
            {picked.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
              <img src={picked.dataUrl} alt={t.verdict.yourImage} className="max-h-72 w-auto max-w-[60%] rounded-md border object-contain" />
            ) : picked.kind === "pdf" ? (
              <span className="flex items-center gap-3 rounded-md border bg-surface-2 p-4">
                <FileText aria-hidden="true" className="size-8 text-muted-foreground" />
                <span className="min-w-0 break-words text-body">{picked.name}</span>
              </span>
            ) : (
              <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border bg-surface-2 p-3 text-body">{picked.text}</p>
            )}
            <Button variant="ghost" size="icon" aria-label={t.upload.change} className="ml-auto" onClick={() => setPicked(null)}>
              <X aria-hidden="true" />
            </Button>
          </div>
          {picked.kind === "image" && picked.note && <p className="text-caption text-subtle-foreground">{picked.note}</p>}
          {picked.kind !== "text" && (
            <div className="flex items-start gap-3 rounded-lg bg-surface-2 p-3">
              <Switch id="keep" checked={keep} onCheckedChange={setKeep} className="mt-2.5" />
              <Label htmlFor="keep" className="min-h-12 flex-1 flex-col items-start gap-1 py-2">
                <span className="text-body font-semibold">{t.upload.keepTitle}</span>
                <span className="text-sm font-normal text-muted-foreground">{fill(t.upload.keepBody, { days: localDigits(RETENTION_DAYS, lang) })}</span>
              </Label>
            </div>
          )}
          <Button size="lg" className="w-full" disabled={busy} onClick={() => void start()}>
            {busy ? <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> : null}
            {busy ? t.upload.sending : t.upload.start}
          </Button>
        </div>
      )}

      {error && (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-unverified-border bg-unverified-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-body text-foreground">{error}</p>
          {lastSubmit.current && (
            <Button variant="outline" size="lg" className="shrink-0" disabled={busy} onClick={() => lastSubmit.current?.()}>
              <RotateCw aria-hidden="true" />
              {t.upload.errors.retry}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
