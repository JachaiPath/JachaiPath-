/*
 * JachaiPath service worker (hand-written, no build plugin).
 *
 * - App shell + offline pages are cached on install.
 * - Pages: network first (with a timeout for slow 2G/3G), then the cached
 *   copy, then the offline page in the right language.
 * - Build assets, fonts, icons and sample images: cache first (immutable).
 * - API calls are never cached here; saved verdicts live in the app's own
 *   on-device storage so they can be shown offline without identity data.
 */
const VERSION = "jp-v1"
const SHELL = `${VERSION}-shell`
const PAGES = `${VERSION}-pages`
const ASSETS = `${VERSION}-assets`
const PAGE_LIMIT = 30
const NETWORK_TIMEOUT_MS = 6000

const PRECACHE = [
  "/bn",
  "/en",
  "/bn/offline",
  "/en/offline",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/icon-192.png",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

function isAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/samples/") ||
    /\.(woff2|png|webp|svg|jpg|jpeg)$/.test(url.pathname)
  )
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("timeout")), ms)
    promise.then(
      (v) => {
        clearTimeout(id)
        resolve(v)
      },
      (e) => {
        clearTimeout(id)
        reject(e)
      }
    )
  })
}

async function handlePage(request) {
  const url = new URL(request.url)
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS)
    if (response.ok && response.type === "basic") {
      const copy = response.clone()
      caches.open(PAGES).then((c) => c.put(request, copy).then(() => trim(PAGES, PAGE_LIMIT)))
    }
    return response
  } catch {
    const cached = (await caches.match(request)) || (await caches.match(url.pathname))
    if (cached) return cached
    const lang = url.pathname.startsWith("/en") ? "en" : "bn"
    return (await caches.match(`/${lang}/offline`)) || Response.error()
  }
}

async function handleAsset(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    const copy = response.clone()
    caches.open(ASSETS).then((c) => c.put(request, copy))
  }
  return response
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === "navigate") {
    event.respondWith(handlePage(request))
  } else if (isAsset(url)) {
    event.respondWith(handleAsset(request))
  }
})
