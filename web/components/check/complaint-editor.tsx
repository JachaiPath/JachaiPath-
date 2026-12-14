"use client"

import { ArrowLeft, Copy, Download, ExternalLink, Phone, Printer, Share2 } from "lucide-react"
import Link from "next/link"
import { use, useCallback, useEffect, useState } from "react"
import { DataView } from "@/components/data-state/data-view"
import { SourceLine } from "@/components/evidence/source-line"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLiteToast } from "@/components/ui/lite"
import { Textarea } from "@/components/ui/textarea"
import { useResource } from "@/hooks/use-resource"
import { api, type ComplaintDraft } from "@/lib/api"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

export function ComplaintEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { lang } = useI18n()
  const t = useSection("check").complaint
  // The draft can be read in either language, whatever language the app is in.
  const [draftLang, setDraftLang] = useState<"bn" | "en">(lang)
  const draft = useResource(`complaint:${id}:${draftLang}`, () => api.getComplaint(id, draftLang))

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Link href={`/${lang}/check/${id}`} className="no-print inline-flex min-h-12 items-center gap-2 self-start text-base text-primary underline underline-offset-4">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.backToResult}
      </Link>
      <div className="no-print">
        <h1 className="text-h1">{t.title}</h1>
        <p className="mt-1 text-body-lg text-muted-foreground">{t.lead}</p>
      </div>
      <Tabs value={draftLang} onValueChange={(v) => setDraftLang(v as "bn" | "en")} className="gap-6">
        <div className="no-print">
          <span id="draft-lang" className="mb-2 block text-body font-semibold">
            {t.language}
          </span>
          <TabsList aria-labelledby="draft-lang" className="h-12 w-full sm:w-auto">
            {(["bn", "en"] as const).map((l) => (
              <TabsTrigger key={l} value={l} lang={l} className="min-h-10 px-5 text-base data-[state=inactive]:text-foreground">
                {l === "bn" ? "বাংলা" : "English"}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {(["bn", "en"] as const).map((l) => (
          <TabsContent key={l} value={l}>
            {/* Only the selected language's draft is fetched and shown. */}
            {draftLang === l && (
              <DataView
                resource={draft}
                skeleton={
                  <div className="flex flex-col gap-3">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-80 w-full" />
                  </div>
                }
              >
                {(d) => <Editor id={id} draft={d} draftLang={draftLang} />}
              </DataView>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

function Editor({ id, draft, draftLang }: { id: string; draft: ComplaintDraft; draftLang: "bn" | "en" }) {
  const { lang } = useI18n()
  const t = useSection("check").complaint
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const toast = useLiteToast()
  useEffect(() => {
    // a new language fetches a new draft
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSubject(draft.subject)
    setBody(draft.body)
  }, [draft])
  const full = `${subject}\n\n${body}`
  const log = useCallback((channel: string) => void api.logComplaint(id, channel).catch(() => {}), [id])

  return (
    <div className="flex flex-col gap-6">
      {/* What Print puts on paper: the draft as edited, nothing else from the page. */}
      <div className="hidden print:block" lang={draftLang}>
        <p className="text-h2">{subject}</p>
        <p className="mt-4 whitespace-pre-wrap text-body">{body}</p>
      </div>
      <div className="no-print flex flex-col gap-4 rounded-xl border bg-card p-4 elev-1 md:p-5">
        <div className="grid gap-2">
          <Label htmlFor="c-subject">{t.subject}</Label>
          <Input id="c-subject" lang={draftLang} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="c-body">{t.body}</Label>
          <Textarea id="c-body" lang={draftLang} rows={16} value={body} onChange={(e) => setBody(e.target.value)} className="font-sans" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button
            size="lg"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(full)
                toast(t.copied)
                log("copy")
              } catch {
                toast(t.copyFailed)
              }
            }}
          >
            <Copy aria-hidden="true" />
            {t.copy}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={async () => {
              try {
                if (navigator.share) {
                  await navigator.share({ title: subject, text: full })
                  log("share")
                } else {
                  await navigator.clipboard.writeText(full)
                  toast(t.copied)
                }
              } catch (error) {
                if (!(error instanceof DOMException && error.name === "AbortError")) toast(t.copyFailed)
              }
            }}
          >
            <Share2 aria-hidden="true" />
            {t.share}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => {
              const blob = new Blob([full], { type: "text/plain;charset=utf-8" })
              const a = document.createElement("a")
              a.href = URL.createObjectURL(blob)
              a.download = `jachaipath-complaint-${id}-${draftLang}.txt`
              a.click()
              setTimeout(() => URL.revokeObjectURL(a.href), 2000)
              log("download")
            }}
          >
            <Download aria-hidden="true" />
            {t.download}
          </Button>
          <Button size="lg" variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t.print}
          </Button>
        </div>
      </div>

      <section aria-labelledby="where-title" className="no-print">
        <h2 id="where-title" className="text-h2">
          {t.where}
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {draft.channels.map((c) => (
            <li key={c.key} className="rounded-lg border bg-card p-4 elev-1">
              <p className="text-h3">{c.name[lang]}</p>
              {c.kind === "phone" && c.value && (
                <Button asChild size="lg" variant="outline" className="mt-3">
                  <a href={`tel:${c.value}`} onClick={() => log("phone")}>
                    <Phone aria-hidden="true" />
                    {t.call} {c.value}
                  </a>
                </Button>
              )}
              {c.kind === "web" && c.value && (
                <Button asChild size="lg" variant="outline" className="mt-3">
                  <a href={c.value} target="_blank" rel="noreferrer noopener" onClick={() => log("web")}>
                    <ExternalLink aria-hidden="true" />
                    {t.open}
                  </a>
                </Button>
              )}
              {!c.source.verified && <p className="mt-2 text-sm font-medium text-unverified">{t.unverifiedChannel}</p>}
              <SourceLine source={c.source} className="mt-3" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
