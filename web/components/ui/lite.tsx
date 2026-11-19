"use client"

/*
 * Lightweight, dependency-free controls for worker pages (slow phones):
 * native checkbox / radio, a native <dialog>, and a tiny toast. Staff pages
 * keep the richer shadcn/Radix versions.
 */
import { Check } from "lucide-react"
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export function LiteCheckbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cn("relative inline-flex size-6 shrink-0", className)}>
      <input
        type="checkbox"
        className="peer size-6 cursor-pointer appearance-none rounded-[6px] border-2 border-input bg-card checked:border-primary checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      <Check aria-hidden="true" className="pointer-events-none absolute inset-0.5 hidden size-5 text-primary-foreground peer-checked:block" strokeWidth={3} />
    </span>
  )
}

export function LiteRadio({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cn("relative inline-flex size-6 shrink-0", className)}>
      <input
        type="radio"
        className="peer size-6 cursor-pointer appearance-none rounded-full border-2 border-input bg-card checked:border-primary disabled:cursor-not-allowed"
        {...props}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-[7px] hidden rounded-full bg-primary peer-checked:block" />
    </span>
  )
}

/** Modal confirm built on the native <dialog> (focus trap + Esc handled by the browser). */
export function LiteDialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby="lite-dialog-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border bg-popover p-0 text-popover-foreground elev-4 backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-3 p-5">
        <h2 id="lite-dialog-title" className="text-h3">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}

type Toast = { id: number; text: string }
const ToastCtx = createContext<(text: string) => void>(() => {})

/** Announces short confirmations ("Link copied") in a polite live region. */
export function LiteToaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <p key={t.id} className="rounded-lg border bg-popover px-4 py-3 text-body font-medium text-popover-foreground elev-3 motion-safe:animate-in motion-safe:fade-in">
            {t.text}
          </p>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useLiteToast = () => useContext(ToastCtx)
