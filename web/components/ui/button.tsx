import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/*
 * Sizes follow the touch-target rule: nothing a finger presses is under 48px.
 * `sm` / `icon-sm` are 40px for dense desktop tables and grow to 48px on any
 * coarse pointer (touch screens).
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent font-medium text-center transition-colors duration-150 ease-standard outline-none select-none active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline:
          "border-border-strong bg-card text-foreground hover:bg-muted aria-expanded:bg-muted",
        secondary:
          "bg-primary-soft text-primary-soft-foreground hover:bg-[color-mix(in_srgb,var(--primary-soft),var(--primary)_10%)]",
        ghost: "text-foreground hover:bg-muted aria-expanded:bg-muted",
        destructive: "bg-risk-solid text-white hover:bg-risk dark:text-[#1a0806]",
        link: "h-auto! px-0! text-primary underline underline-offset-4 decoration-1 hover:decoration-2",
      },
      size: {
        default: "min-h-12 px-5 py-2 text-base",
        lg: "min-h-14 px-6 py-3 text-body-lg font-semibold",
        sm: "min-h-10 px-3.5 py-1.5 text-sm pointer-coarse:min-h-12 [&_svg:not([class*='size-'])]:size-4",
        xs: "min-h-10 px-3 py-1 text-sm pointer-coarse:min-h-12 [&_svg:not([class*='size-'])]:size-4",
        icon: "size-12",
        "icon-sm": "size-10 pointer-coarse:size-12 [&_svg:not([class*='size-'])]:size-4",
        "icon-xs": "size-10 pointer-coarse:size-12 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-14",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
