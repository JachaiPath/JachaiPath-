import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/* Badges may wrap: Bangla labels must never be clipped. */
const badgeVariants = cva(
  "group/badge inline-flex min-h-6 w-fit max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium [&>svg]:pointer-events-none [&>svg]:size-3.5 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-primary-soft text-primary-soft-foreground",
        neutral: "border-border bg-surface-2 text-muted-foreground",
        outline: "border-border-strong text-foreground",
        verified: "border-verified-border bg-verified-soft text-verified",
        unverified: "border-unverified-border bg-unverified-soft text-unverified",
        risk: "border-risk-border bg-risk-soft text-risk",
        destructive: "border-risk-border bg-risk-soft text-risk",
        ghost: "border-transparent text-muted-foreground",
        link: "border-transparent text-primary underline underline-offset-4",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
