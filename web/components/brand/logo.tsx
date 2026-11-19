import { clsx as cn } from "clsx"

/**
 * Brand mark: a road seen in perspective ("path" = পথ). It deliberately uses
 * no check mark or shield, so it can never be mistaken for a verdict icon.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M9 26.5 14.2 6.5M23 26.5 17.8 6.5"
        className="stroke-primary-foreground"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M16 25.5v-3.2M16 18.6v-2.6M16 12.6v-2"
        className="stroke-primary-foreground"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

export function Wordmark({
  name,
  className,
}: {
  name: string
  className?: string
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-h3 text-foreground">{name}</span>
    </span>
  )
}
