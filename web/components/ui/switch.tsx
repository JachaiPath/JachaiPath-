"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/*
 * Accessible switch without a Radix runtime: a <button role="switch">.
 * 28x48 visual; the ::after area makes the touch target 48x68. Pair it with a
 * <Label htmlFor> in a row of at least 48px.
 */
function Switch({
  className,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  ...props
}: Omit<React.ComponentProps<"button">, "onChange"> & {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
}) {
  const [inner, setInner] = React.useState(defaultChecked ?? false)
  const on = checked ?? inner
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-slot="switch"
      data-state={on ? "checked" : "unchecked"}
      disabled={disabled}
      onClick={() => {
        if (checked === undefined) setInner(!on)
        onCheckedChange?.(!on)
      }}
      className={cn(
        "peer relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 outline-none after:absolute after:-inset-2.5 disabled:cursor-not-allowed disabled:opacity-50",
        on ? "bg-primary" : "bg-border-strong",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block size-6 rounded-full bg-card shadow-sm transition-transform duration-150",
          on ? "translate-x-5 dark:bg-primary-foreground" : "translate-x-0"
        )}
      />
    </button>
  )
}

export { Switch }
