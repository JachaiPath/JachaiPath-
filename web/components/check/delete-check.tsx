"use client"

import { Loader2, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { LiteDialog, useLiteToast } from "@/components/ui/lite"
import { api, isApiError } from "@/lib/api"
import { forgetCheck, ownerToken } from "@/lib/client-store"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

export function DeleteCheck({ id, requiresToken }: { id: string; requiresToken?: boolean }) {
  const { lang } = useI18n()
  const t = useSection("check").verdict.privacy
  const router = useRouter()
  const toast = useLiteToast()
  const [confirming, setConfirming] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  const [deleting, setDeleting] = useState(false)

  if (requiresToken && !ownerToken(id)) return null

  async function removeData() {
    setDeleteError("")
    setDeleting(true)
    try {
      const result = await api.deleteCheck(id, ownerToken(id))
      if (result.deleted !== true) throw new Error("delete_unconfirmed")
    } catch (error) {
      // A lost success response may be followed by an already-removed result.
      if (!(isApiError(error) && error.code === "not_found" && error.detail === "not_found")) {
        setDeleteError(isApiError(error) && error.code === "conflict" ? t.busy : t.retry)
        setDeleting(false)
        return
      }
    }
    forgetCheck(id)
    toast(t.deleted)
    router.replace(`/${lang}`)
  }

  return (
    <>
      <Button variant="outline" className="mt-3" onClick={() => { setDeleteError(""); setConfirming(true) }}>
          <Trash2 aria-hidden="true" />
          {t.delete}
        </Button>
      <LiteDialog open={confirming} onClose={() => setConfirming(false)} title={t.confirmTitle}>
        <p className="text-body text-muted-foreground">{t.confirmBody}</p>
        {deleteError && <p role="alert" className="text-risk">{deleteError}</p>}
        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setConfirming(false)}>
            {t.cancel}
          </Button>
          <Button variant="destructive" disabled={deleting} onClick={() => void removeData()}>
            {deleting ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
            {t.confirm}
          </Button>
        </div>
      </LiteDialog>
    </>
  )
}
