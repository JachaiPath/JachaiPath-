/**
 * Loads key worker pages at 360px on an emulated slow 3G connection with a 4x
 * slower CPU, cold cache, and reports first paint, load and bytes transferred.
 *   node scripts/slow-network.mjs http://localhost:3000
 */
import { chromium } from "playwright-core"

const base = process.argv[2] ?? "http://localhost:3000"
const browser = await chromium.launch({ channel: "msedge" })
const pages = ["/bn", "/bn/check", "/bn/about"]
for (const path of pages) {
  // A real Android Chrome user agent: Next.js treats "HeadlessChrome" as a bot and
  // serves it uncompressed, which would overstate what a phone downloads.
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send("Network.enable")
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 })
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  let bytes = 0
  cdp.on("Network.loadingFinished", (e) => (bytes += e.encodedDataLength))
  const t0 = Date.now()
  await page.goto(base + path, { waitUntil: "load", timeout: 120000 })
  const loadMs = Date.now() - t0
  const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null)
  console.log(`${path}: first contentful paint ${fcp ? Math.round(fcp) : "?"} ms · load ${loadMs} ms · ${(bytes / 1024).toFixed(0)} KB transferred`)
  await ctx.close()
}
await browser.close()
