/**
 * End-to-end smoke test against a running stack (the mock API profile is enough).
 *   node tests/e2e/smoke.mjs [base-url]            default http://localhost:3000
 * Browser: PW_CHANNEL=msedge|chrome uses an installed browser; unset uses Playwright's Chromium
 * (`npx playwright-core install chromium-headless-shell`).
 *
 * home -> check (upload tests/fixtures/offer-letter.webp) -> result -> complaint Copy works,
 * then: history lists the check, the manual-entry form validates and runs, and the emergency bar
 * shows on a phone. Exits non-zero on the first failure.
 */
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright-core"

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "")
const fixture = fileURLToPath(new URL("../fixtures/offer-letter.webp", import.meta.url))
const channel = process.env.PW_CHANNEL
const browser = await chromium.launch(channel ? { channel } : {})
const context = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: "en-GB" })
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
const page = await context.newPage()
const errors = []
page.on("pageerror", (e) => errors.push(e.message))

let step = 0
async function check(name, fn) {
  step += 1
  try {
    await fn()
    console.log(`ok ${step} - ${name}`)
  } catch (e) {
    console.error(`not ok ${step} - ${name}\n  ${String(e.message ?? e).split("\n")[0]}`)
    const shot = join(process.env.SMOKE_OUT ?? tmpdir(), `jachaipath-smoke-failure-${step}.png`)
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {})
    console.error(`  screenshot: ${shot}`)
    await browser.close()
    process.exit(1)
  }
}

await check("home page loads with one primary action", async () => {
  await page.goto(`${base}/en`, { waitUntil: "networkidle" })
  await page.getByRole("heading", { level: 1 }).waitFor()
  await page.getByRole("link", { name: "Check an offer" }).first().click()
  await page.waitForURL(/\/en\/check$/)
})

await check("consent, then upload the fixture photo", async () => {
  // First visit shows the consent notice; wait for whichever screen appears.
  const accept = page.getByRole("button", { name: "I understand, start" })
  const notice = page.getByText("Do not upload NID or passport images")
  await accept.or(notice).first().waitFor()
  if (await accept.isVisible()) await accept.click()
  await notice.waitFor()
  await page.locator('input[type=file][accept="image/*"]:not([capture])').setInputFiles(fixture)
  await page.getByRole("button", { name: "Start the check" }).click()
})

let resultUrl = ""
await check("result renders with its evidence and sources", async () => {
  await page.waitForURL(/\/en\/check\/[\w-]+$/, { timeout: 60_000 })
  resultUrl = page.url()
  const verdict = page.locator('[id^="verdict-"][id$="-title"]')
  await verdict.waitFor({ timeout: 90_000 })
  const label = (await verdict.textContent())?.trim()
  if (!["Verified", "Could not verify", "High-risk signals"].includes(label)) throw new Error(`unexpected verdict ${label}`)
  await page.getByRole("heading", { name: "Evidence" }).waitFor()
  if ((await page.getByText(/^Source/).count()) === 0) throw new Error("no source lines under the evidence")
  console.log(`   verdict: ${label}`)
})

await check("complaint draft: Copy puts the letter on the clipboard", async () => {
  await page.getByRole("link", { name: "Draft a complaint" }).click()
  await page.waitForURL(/\/complaint$/)
  const subject = await page.locator("#c-subject").inputValue({ timeout: 20_000 })
  await page.getByRole("button", { name: "Copy the text" }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  if (!copied.startsWith(subject)) throw new Error("clipboard does not hold the draft")
  await page.getByRole("tab", { name: "বাংলা" }).click()
  await page.waitForFunction(() => /[ঀ-৿]/.test(document.querySelector("#c-body")?.value ?? ""), null, { timeout: 20_000 })
})

await check("history lists the check (verdict, date, agency only)", async () => {
  await page.goto(`${base}/en/history`, { waitUntil: "networkidle" })
  const id = resultUrl.split("/").pop()
  await page.locator(`a[href="/en/check/${id}"]`).waitFor()
})

await check("emergency help bar with a tel: link on a phone", async () => {
  const bar = page.getByRole("complementary", { name: "Emergency help" })
  await bar.waitFor()
  if (!(await bar.locator('a[href^="tel:"]').count())) throw new Error("no tel: link")
})

await check("manual entry: validation messages, then a check runs", async () => {
  await page.goto(`${base}/en/check`, { waitUntil: "networkidle" })
  await page.getByRole("button", { name: "Enter details" }).click()
  await page.getByRole("button", { name: "Start the check" }).click()
  await page.getByText("Enter the agency name or the licence number.").waitFor()
  await page.getByText("Choose a country.").waitFor()
  await page.getByLabel("Agency name").fill("Alpha Demo Recruiting")
  await page.getByLabel("Licence number (RL)").fill("RL-D0142")
  await page.getByLabel("Country of the job").selectOption("SA")
  await page.getByLabel(/Total cost/).fill("950000")
  await page.getByRole("button", { name: "Start the check" }).click()
  await page.locator('[id^="verdict-"][id$="-title"]').waitFor({ timeout: 90_000 })
  const label = (await page.locator('[id^="verdict-"][id$="-title"]').textContent())?.trim()
  if (label !== "High-risk signals") throw new Error(`expected High-risk signals for a fee far above the limit, got ${label}`)
})

await check("no page errors", async () => {
  if (errors.length) throw new Error(errors.join(" | "))
})
await browser.close()
console.log(`all ${step} checks passed`)
