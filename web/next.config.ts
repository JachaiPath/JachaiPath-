import type { NextConfig } from "next"

/**
 * The browser talks to the FastAPI backend through /api/* on the same origin,
 * so staff session cookies stay httpOnly + SameSite=Lax and no CORS is needed.
 * API_INTERNAL_URL is where this server reaches the API (Docker: http://api:8000).
 */
const apiTarget = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000"

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiTarget}/:path*` }]
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // FRAME_ANCESTORS (build time) lets a host page embed the app, e.g. a Hugging Face Space;
          // otherwise no site may frame it.
          process.env.FRAME_ANCESTORS
            ? { key: "Content-Security-Policy", value: `frame-ancestors ${process.env.FRAME_ANCESTORS}` }
            : { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ]
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
