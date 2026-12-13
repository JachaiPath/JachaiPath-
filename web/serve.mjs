/**
 * Production launcher for the Next.js standalone server (`node serve.mjs`).
 *
 * Next only fills X-Forwarded-For when it is absent (`??=`), so a browser could send
 * any address it likes and the API would rate-limit and audit that made-up address.
 * Before Next sees a request, this rewrites X-Forwarded-For to the one address we
 * can trust, which is then the only value the API receives through the /api rewrite.
 *
 * TRUSTED_PROXY_HOPS = number of reverse proxies in front of this server that append
 * to X-Forwarded-For (0: browsers connect directly, the docker-compose default;
 * 1: one proxy such as Hugging Face Spaces, nginx or a load balancer).
 */
import http from "node:http"
import { pathToFileURL } from "node:url"

const hops = Math.max(0, Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "0", 10) || 0)

export function trustedClient(req) {
  const chain = String(req.headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  chain.push(req.socket?.remoteAddress ?? "unknown")
  // The last `hops` entries were added by proxies we trust, so the entry before them is the client.
  // Anything further left was supplied by the client and is ignored.
  return chain[Math.max(0, chain.length - 1 - hops)]
}

const emit = http.Server.prototype.emit
http.Server.prototype.emit = function patchedEmit(event, req, ...rest) {
  if (event === "request" && req && req.headers) {
    req.headers["x-forwarded-for"] = trustedClient(req)
    delete req.headers["x-real-ip"]
    delete req.headers["forwarded"]
  }
  return emit.call(this, event, req, ...rest)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await import("./server.js")
