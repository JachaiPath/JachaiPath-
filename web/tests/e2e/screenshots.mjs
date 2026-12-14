/**
 * Screenshots for docs/screenshots: home, check, processing and result at 360 and 1280 px.
 *   node tests/e2e/screenshots.mjs [base-url] [out-dir]
 * Needs a running stack (mock profile is fine). "Processing" holds the status response at
 * "running" for a moment, since a mock check finishes almost at once.
 */
import { mkdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright-core"

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "")
const out = process.argv[3] ?? fileURLToPath(new URL("../../../docs/screenshots", import.meta.url))
mkdirSync(out, { recursive: true })
const channel = process.env.PW_CHANNEL
const browser = await chromium.launch(channel ? { channel } : {})

const start = await fetch(`${base}/api/v1/checks`, { method: "POST", body: (() => { const f = new FormData(); f.set("sampleId", "sample-qa-driver"); f.set("consent", "true"); return f })() })
const { checkId } = await start.json()
const done = await (await fetch(`${base}/api/v1/checks/${checkId}`)).json()
const running = { ...done, status: "running", evidence: null, completedAt: null,
  steps: done.steps.map((s, i) => (i < 3 ? s : i === 3 ? { ...s, status: "running", outcome: null } : { ...s, status: "pending", outcome: null })) }

for (const width of [360, 1280]) {
  for (const lang of ["bn", "en"]) {
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 800 : 900 } })
    await context.addInitScript(() => localStorage.setItem("jp:consent:v1", "true"))
    const page = await context.newPage()
    const shot = async (name) => {
      await page.waitForTimeout(500)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      if (overflow > 0) console.warn(`  ! ${name} ${lang} ${width}px scrolls sideways by ${overflow}px`)
      await page.screenshot({ path: `${out}/${name}-${lang}-${width}.png`, fullPage: true })
    }
    await page.goto(`${base}/${lang}`, { waitUntil: "networkidle" })
    await shot("home")
    await page.goto(`${base}/${lang}/check`, { waitUntil: "networkidle" })
    await shot("check")
    await page.route(`**/api/v1/checks/${checkId}`, (r) => r.fulfill({ json: running }))
    await page.goto(`${base}/${lang}/check/${checkId}`, { waitUntil: "networkidle" })
    await page.waitForTimeout(1500)
    await shot("processing")
    await page.unroute(`**/api/v1/checks/${checkId}`)
    await page.goto(`${base}/${lang}/check/${checkId}`, { waitUntil: "networkidle" })
    await page.locator('[id^="verdict-"][id$="-title"]').waitFor({ timeout: 60_000 })
    await shot("result")
    await context.close()
  }
}
await browser.close()
console.log(`screenshots in ${out}`)
