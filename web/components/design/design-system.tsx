"use client"

import { Camera, Download, Share2, Volume2 } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { DataView } from "@/components/data-state/data-view"
import { EmptyState, ErrorState, OfflineState } from "@/components/data-state/states"
import { SourceLine } from "@/components/evidence/source-line"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { VerdictBadge, VerdictPanel } from "@/components/verdict/verdict-badge"
import { useLocalFlag } from "@/hooks/use-local-flag"
import { useResource } from "@/hooks/use-resource"
import { api, VERDICT_STATES, type SourceRef } from "@/lib/api"
import { formatDate, formatNumber, formatTaka } from "@/lib/format"
import { useI18n } from "@/lib/i18n/client"

const swatchGroups: { title: [string, string]; tokens: string[] }[] = [
  {
    title: ["নিরপেক্ষ রং", "Neutrals"],
    tokens: ["background", "card", "surface-2", "border", "border-strong", "foreground", "muted-foreground", "subtle-foreground"],
  },
  { title: ["প্রধান রং", "Primary"], tokens: ["primary", "primary-hover", "primary-foreground", "primary-soft", "primary-soft-foreground"] },
  { title: ["তথ্য মিলেছে", "Verified"], tokens: ["verified", "verified-solid", "verified-soft", "verified-border"] },
  { title: ["যাচাই করা যায়নি", "Could not verify"], tokens: ["unverified", "unverified-solid", "unverified-soft", "unverified-border"] },
  { title: ["উচ্চ ঝুঁকির লক্ষণ", "High-risk signals"], tokens: ["risk", "risk-solid", "risk-soft", "risk-border"] },
]

const demoSources: { label: [string, string]; source: SourceRef }[] = [
  {
    label: ["যাচাই করা উৎস (উদাহরণ)", "Verified source (example)"],
    source: {
      id: "ex-verified",
      name: { bn: "উদাহরণ উৎস", en: "Example source" },
      url: "https://example.org",
      sourceDate: "2026-10-01",
      verified: true,
      demo: false,
    },
  },
  {
    label: ["যাচাই বাকি উৎস", "Unverified source"],
    source: {
      id: "ex-unverified",
      name: { bn: "সরকারি খরচের সীমা (সার্কুলার)", en: "Government cost ceiling (circular)" },
      url: null,
      sourceDate: "2026-11-01",
      verified: false,
      demo: false,
    },
  },
  {
    label: ["ডেমো সারি", "Demo row"],
    source: {
      id: "ex-demo",
      name: { bn: "ডেমো লাইসেন্স তালিকা", en: "Demo licence snapshot" },
      url: null,
      sourceDate: "2026-11-10",
      verified: true,
      demo: true,
    },
  },
]

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t py-10 first:border-t-0 first:pt-0">
      <h2 id={id} className="text-h2">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  )
}

function Swatch({ token }: { token: string }) {
  const [hex, setHex] = useState("")
  useEffect(() => {
    const read = () =>
      setHex(getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim())
    read()
    const obs = new MutationObserver(read)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => obs.disconnect()
  }, [token])
  return (
    <li className="flex items-center gap-3">
      <span className="size-12 shrink-0 rounded-md border" style={{ background: `var(--${token})` }} />
      <span className="min-w-0">
        <span className="block font-mono text-sm">--{token}</span>
        <span className="block font-mono text-caption text-subtle-foreground">{hex}</span>
      </span>
    </li>
  )
}

export function DesignSystem() {
  const { lang } = useI18n()
  const L = (bn: string, en: string) => (lang === "bn" ? bn : en)
  const [failMode, toggleFail] = useLocalFlag("jp:mock-fail")
  const [reloadKey, setReloadKey] = useState(0)

  const samples = useResource(`design-samples-${reloadKey}`, () => api.coachTrades())

  return (
    <div className="container-app py-8 md:py-12">
      <header className="mb-10 max-w-3xl">
        <p className="text-sm font-semibold text-primary">{L("ধাপ ১", "Stage 1")}</p>
        <h1 className="text-h1">{L("ডিজাইন সিস্টেম", "Design system")}</h1>
        <p className="mt-2 text-body-lg text-muted-foreground">
          {L(
            "সব রং, লেখার মাপ ও উপাদান এক জায়গায়। থিম ও ভাষা বদলে দেখুন।",
            "Every colour, type size and component in one place. Switch theme and language to check them."
          )}
        </p>
      </header>

      <Section id="ds-colour" title={L("রং", "Colour")}>
        <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
          {swatchGroups.map((g) => (
            <div key={g.title[1]}>
              <h3 className="text-h3">{L(...g.title)}</h3>
              <ul className="mt-3 grid gap-3">
                {g.tokens.map((tk) => (
                  <Swatch key={tk} token={tk} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="ds-type" title={L("লেখার মাপ", "Type scale")}>
        <div className="grid gap-5">
          {(
            [
              ["text-display", "display"],
              ["text-h1", "h1"],
              ["text-h2", "h2"],
              ["text-h3", "h3"],
              ["text-body-lg", "body-lg"],
              ["text-body", "body"],
              ["text-small", "small"],
              ["text-caption", "caption"],
            ] as const
          ).map(([cls, name]) => (
            <div key={name} className="grid gap-1 md:grid-cols-[8rem_1fr] md:items-baseline md:gap-6">
              <span className="font-mono text-caption text-subtle-foreground">{name}</span>
              <p className={cls}>
                {L(
                  "টাকা দেওয়ার আগে চাকরির অফার যাচাই করুন — ক্ষ, ষ্ণ, ন্ত্র, ঙ্ক্ষ",
                  "Check a job offer before you pay anyone — 0123456789"
                )}
              </p>
            </div>
          ))}
          <p className="text-body text-muted-foreground">
            {L("সংখ্যা ও তারিখ:", "Numbers and dates:")} {formatTaka(165000, lang)} ·{" "}
            {formatNumber(12.5, lang)} · {formatDate("2026-11-15", lang)}
          </p>
        </div>
      </Section>

      <Section id="ds-buttons" title={L("বোতাম", "Buttons")}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg">
              <Camera aria-hidden="true" className="size-6" />
              {L("অফার যাচাই করুন", "Check an offer")}
            </Button>
            <Button>{L("প্রধান", "Primary")}</Button>
            <Button variant="secondary">
              <Volume2 aria-hidden="true" />
              {L("বাংলায় শুনুন", "Listen in Bangla")}
            </Button>
            <Button variant="outline">
              <Share2 aria-hidden="true" />
              {L("শেয়ার করুন", "Share")}
            </Button>
            <Button variant="ghost">
              <Download aria-hidden="true" />
              {L("ডাউনলোড", "Download")}
            </Button>
            <Button variant="destructive">{L("মুছে ফেলুন", "Delete")}</Button>
            <Button variant="link">{L("ফলাফল ভুল মনে হচ্ছে?", "Think this result is wrong?")}</Button>
            <Button disabled>{L("বন্ধ", "Disabled")}</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline">
              {L("ছোট (ডেস্কটপ টেবিল)", "Small (desktop tables)")}
            </Button>
            <Button size="icon" variant="outline" aria-label={L("শুনুন", "Listen")}>
              <Volume2 aria-hidden="true" />
            </Button>
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {L(
              "সব বোতাম কমপক্ষে ৪৮ পিক্সেল। ছোট বোতাম শুধু মাউসে ৪০ পিক্সেল, টাচস্ক্রিনে ৪৮।",
              "Every button is at least 48px. Small buttons are 40px with a mouse and grow to 48px on touch screens."
            )}
          </p>
        </div>
      </Section>

      <Section id="ds-verdict" title={L("ফলাফলের তিন অবস্থা", "The three verdict states")}>
        <div className="flex flex-wrap gap-3">
          {VERDICT_STATES.map((s) => (
            <VerdictBadge key={s} state={s} size="sm" />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          {VERDICT_STATES.map((s) => (
            <VerdictBadge key={s} state={s} size="lg" />
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {VERDICT_STATES.map((s) => (
            <VerdictPanel key={s} state={s} />
          ))}
        </div>
      </Section>

      <Section id="ds-evidence" title={L("প্রমাণ কার্ড ও উৎস", "Evidence card and source line")}>
        <div className="grid gap-4 lg:grid-cols-3">
          {demoSources.map((d) => (
            <Card key={d.source.id}>
              <CardHeader>
                <CardTitle>{L(...d.label)}</CardTitle>
                <CardDescription>
                  {L("প্রতিটি প্রমাণ কার্ডের নিচে উৎস ও তারিখ থাকে।", "Every evidence card ends with its source and date.")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-body">
                  {L("লাইসেন্স অবস্থা: সক্রিয়", "Licence status: active")}
                </p>
              </CardContent>
              <CardFooter>
                <SourceLine
                  source={d.source}
                  rule={{ table: "licence_snapshot", ruleId: "L1a-active", rowVersion: 2 }}
                />
              </CardFooter>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="ds-states" title={L("ডেটার অবস্থা", "Data states")}>
        <div className="mb-5 flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
          <div className="flex items-center gap-3">
            <Switch id="fail" checked={failMode} onCheckedChange={toggleFail} />
            <Label htmlFor="fail" className="min-h-12">
              {L("ডেমো: সব অনুরোধ ব্যর্থ করুন", "Demo: make every request fail")}
            </Label>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            {L("আবার লোড করুন", "Reload live example")}
          </Button>
          <div className="w-full">
            <DataView
              resource={samples}
              skeleton={<Skeleton className="h-16 w-full" />}
            >
              {(data) => (
                <p className="rounded-md bg-verified-soft px-4 py-3 text-body text-verified">
                  {L(
                    `লাইভ উদাহরণ: সার্ভার থেকে ${formatNumber(data.length, lang)}টি কাজের প্রশ্নমালা লোড হয়েছে।`,
                    `Live example: loaded ${data.length} trade question set(s) from the server.`
                  )}
                </p>
              )}
            </DataView>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div aria-hidden="true" className="flex flex-col gap-3 rounded-lg border bg-card p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="mt-2 h-24 w-full" />
          </div>
          <EmptyState />
          <ErrorState onRetry={() => {}} />
          <OfflineState onRetry={() => {}} />
        </div>
      </Section>

      <Section id="ds-forms" title={L("ফর্ম", "Form controls")}>
        <div className="grid max-w-2xl gap-5">
          <div className="grid gap-2">
            <Label htmlFor="ds-input">{L("এজেন্সির নাম", "Agency name")}</Label>
            <Input id="ds-input" placeholder={L("যেমন: আলফা ডেমো রিক্রুটিং", "e.g. Alpha Demo Recruiting")} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ds-text">{L("আপনার কথা", "Your message")}</Label>
            <Textarea id="ds-text" rows={3} />
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id="ds-check" />
            <Label htmlFor="ds-check" className="min-h-12 flex-1">
              {L("আমার ছবি রেখে দিন", "Keep my photo")}
            </Label>
          </div>
          <RadioGroup defaultValue="a" className="grid gap-1">
            {[
              ["a", L("ক্যামেরা", "Camera")],
              ["b", L("গ্যালারি", "Gallery")],
            ].map(([v, label]) => (
              <div key={v} className="flex items-center gap-3">
                <RadioGroupItem value={v} id={`ds-r-${v}`} />
                <Label htmlFor={`ds-r-${v}`} className="min-h-12 flex-1">
                  {label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      </Section>

      <Section id="ds-shape" title={L("জায়গা, কোণ ও ছায়া", "Spacing, radius and elevation")}>
        <div className="flex flex-wrap items-end gap-4">
          {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => (
            <div key={n} className="flex flex-col items-center gap-1">
              <span className="bg-primary/80" style={{ width: `${n * 4}px`, height: `${n * 4}px` }} />
              <span className="font-mono text-caption text-subtle-foreground">{n * 4}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-4">
          {(["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl", "rounded-full"] as const).map((r) => (
            <div key={r} className={`flex size-20 items-center justify-center border-2 border-primary bg-primary-soft ${r}`}>
              <span className="font-mono text-caption">{r.replace("rounded-", "")}</span>
            </div>
          ))}
          {(["elev-1", "elev-2", "elev-3", "elev-4"] as const).map((e) => (
            <div key={e} className={`flex size-20 items-center justify-center rounded-lg border bg-card ${e}`}>
              <span className="font-mono text-caption">{e}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="ds-long" title={L("দীর্ঘ লেখার পরীক্ষা", "Long-string test")}>
        <div className="grid gap-4 md:grid-cols-3">
          {[180, 260, 320].map((w) => (
            <div key={w} className="rounded-lg border bg-card p-3" style={{ maxWidth: w }}>
              <Badge variant="unverified">
                {L("উৎস এখনো যাচাই হয়নি, সংশ্লিষ্ট মন্ত্রণালয়ের পরিপত্র দেখুন", "Source not yet verified against the ministry circular")}
              </Badge>
              <p className="mt-2 text-body">
                {L(
                  "প্রবাসীকল্যাণওবৈদেশিককর্মসংস্থানমন্ত্রণালয়ের নিবন্ধিত রিক্রুটিং এজেন্সির তালিকা অনুযায়ী লাইসেন্স সক্রিয় আছে।",
                  "Supercalifragilisticexpialidocious-recruiting-agency-international-limited licence is active."
                )}
              </p>
              <VerdictBadge state="could_not_verify" size="md" className="mt-2" />
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
