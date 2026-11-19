/**
 * Interaction smoke test for the stage-1 shell (run against a production build).
 *   node scripts/smoke.mjs http://localhost:3000
 */
import { chromium } from "playwright-core"

const base = process.argv[2] ?? "http://localhost:3000"
const browser = await chromium.launch({ channel: "msedge" })
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })
const page = await ctx.newPage()
const results = []
const check = (name, ok, extra = "") => results.push(`${ok ? "✓" : "✖"} ${name}${extra ? ` (${extra})` : ""}`)

// 1. root redirects to Bangla
await page.goto(base + "/", { waitUntil: "networkidle" })
check("/ opens Bangla by default", page.url().endsWith("/bn") && (await page.getAttribute("html", "lang")) === "bn")

// 2. keyboard: first Tab shows the skip link, Enter moves focus to <main>
await page.keyboard.press("Tab")
const skip = await page.evaluate(() => {
  const a = document.activeElement
  const r = a.getBoundingClientRect()
  return { text: a.textContent, visible: r.width > 50 && r.height > 20, outline: getComputedStyle(a).outlineStyle }
})
check("skip link is first and visible on focus", skip.visible && skip.text.includes("মূল অংশে"), skip.text)
check("focus outline is drawn", skip.outline === "solid", skip.outline)
await page.keyboard.press("Enter")
check("skip link moves focus to main", await page.evaluate(() => document.activeElement?.id === "main"))

// 3. language toggle keeps the page and remembers the choice
await page.click('a[hreflang="en"]')
await page.waitForURL(/\/en(#.*)?$/, { waitUntil: "domcontentloaded" })
check("language toggle switches to English", (await page.getAttribute("html", "lang")) === "en")
await page.goto(base + "/", { waitUntil: "networkidle" })
check("/ remembers English after switching", page.url().endsWith("/en"))
await page.click('a[hreflang="bn"]')
await page.waitForURL(/\/bn(#.*)?$/, { waitUntil: "domcontentloaded" })

// 4. theme toggle
const before = await page.evaluate(() => document.documentElement.classList.contains("dark"))
await page.click("header button")
const after = await page.evaluate(() => document.documentElement.classList.contains("dark"))
check("theme toggle flips the theme", before !== after)

// 5. offline banner + back online
await ctx.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event("offline")))
await page.waitForTimeout(200)
const offlineText = await page.textContent('[role="status"][aria-live="polite"]')
check("offline banner appears", offlineText.includes("ইন্টারনেট সংযোগ নেই"))
await ctx.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event("online")))
await page.waitForTimeout(200)
const backText = await page.textContent('[role="status"][aria-live="polite"]')
check("back-online message appears", backText.includes("আবার ইন্টারনেট"))

// 6. demo failure switch -> error state with retry -> recovers
await page.goto(base + "/bn/design", { waitUntil: "networkidle" })
await page.click("#fail")
await page.getByRole("button", { name: "আবার লোড করুন" }).click()
await page.waitForSelector('[role="alert"]', { timeout: 5000 })
check("forced failure shows error state", (await page.locator('[role="alert"]').first().textContent()).includes("তথ্য আনা যায়নি"))
await page.click("#fail")
await page.locator('[role="alert"]').first().getByRole("button").click()
await page.waitForSelector("text=লাইভ উদাহরণ", { timeout: 5000 })
check("retry recovers after the switch is off", true)

// 7. service worker caches the shell; offline navigation still works
await page.goto(base + "/bn", { waitUntil: "networkidle" })
const swReady = await page.evaluate(async () => {
  if (!("serviceWorker" in navigator)) return false
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 8000))])
  return !!reg
})
check("service worker registers", swReady)
if (swReady) {
  await page.reload({ waitUntil: "networkidle" })
  await ctx.setOffline(true)
  await page.goto(base + "/bn", { waitUntil: "domcontentloaded" }).catch(() => {})
  check("home page opens offline", (await page.textContent("h1")).includes("যাচাই"))
  await page.goto(base + "/bn/about", { waitUntil: "domcontentloaded" }).catch(() => {})
  check("uncached page shows the offline page", (await page.textContent("h1")).includes("অফলাইনে"))
  await ctx.setOffline(false)
}

await browser.close()
console.log(results.join("\n"))
process.exit(results.some((r) => r.startsWith("✖")) ? 1 : 0)
