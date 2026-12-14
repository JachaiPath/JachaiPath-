"use client"

import { ChevronRight, History, ScanSearch, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useLiteToast } from "@/components/ui/lite"
import { VerdictBadge } from "@/components/verdict/verdict-badge"
import { formatDateTime } from "@/lib/format"
import { clearHistory, listHistory, type HistoryEntry } from "@/lib/history"
import { useI18n } from "@/lib/i18n/client"

/** "My checks": read from this phone's storage only (lib/history.ts). */
export function HistoryList() {
  const { lang, t } = useI18n()
  const h = t.history
  const toast = useLiteToast()
  const [items, setItems] = useState<HistoryEntry[] | null>(null)

  useEffect(() => {
    // storage is only readable after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(listHistory())
  }, [])

  if (items === null) return <div className="min-h-40" aria-hidden="true" />

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-6 elev-1">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <History aria-hidden="true" className="size-6" />
        </span>
        <div>
          <h2 className="text-h2">{h.emptyTitle}</h2>
          <p className="mt-1 text-body text-muted-foreground">{h.emptyBody}</p>
        </div>
        <Button asChild size="lg">
          <Link href={`/${lang}/check`}>
            <ScanSearch aria-hidden="true" />
            {t.home.cta}
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {items.map((e) => (
          <li key={e.id}>
            <Link
              href={`/${lang}/check/${e.id}`}
              className="flex min-h-16 items-center gap-4 rounded-xl border bg-card p-4 elev-1 transition-colors hover:border-primary"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <VerdictBadge state={e.verdict} size="sm" className="self-start" />
                <span className="truncate text-body-lg font-semibold">{e.agency ?? <span className="font-normal text-muted-foreground">{h.agencyUnknown}</span>}</span>
                <span className="text-sm text-muted-foreground">{formatDateTime(e.date, lang)}</span>
              </div>
              <span className="sr-only">{h.open}</span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" size="lg" className="self-start">
            <Trash2 aria-hidden="true" />
            {h.clear}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{h.confirmTitle}</DialogTitle>
            <DialogDescription>{h.confirmBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-3">
            <DialogClose asChild>
              <Button variant="outline" size="lg">
                {h.cancel}
              </Button>
            </DialogClose>
            <DialogClose asChild>
              <Button
                variant="destructive"
                size="lg"
                onClick={() => {
                  clearHistory()
                  setItems([])
                  toast(h.cleared)
                }}
              >
                {h.confirm}
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
