import type { JachaiApi } from "./client"
import { createHttpApi } from "./http"

export type { JachaiApi } from "./client"
export * from "./types"

/**
 * True while the backend runs on seeded demo data (JP_DEMO_MODE on the API).
 * Drives the "demo data" strip. Set NEXT_PUBLIC_DEMO_MODE=false for real data.
 */
export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE !== "false"

/** Browser requests go to /api (same origin); Next rewrites them to the API server. */
// Leave both unset to use the same-origin /api proxy (recommended: staff cookies stay httpOnly, no CORS).
export const api: JachaiApi = createHttpApi(
  process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "/api"
)
