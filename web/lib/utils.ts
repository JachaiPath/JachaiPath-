import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * Class merger that knows our custom type-scale and elevation utilities, so
 * `cn("text-body-lg", "text-muted-foreground")` keeps both instead of
 * treating `text-body-lg` as a colour and dropping it.
 */
const twMerge = extendTailwindMerge<"elevation">({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["display", "h1", "h2", "h3", "body-lg", "body", "small", "caption"] },
      ],
      elevation: [{ elev: ["1", "2", "3", "4"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
