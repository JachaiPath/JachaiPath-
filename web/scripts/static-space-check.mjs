/**
 * Browser check of the static Hugging Face Space build (deploy/static-space).
 *   python scripts/build_static_space.py --out <dir> && (serve <dir>) && node scripts/static-space-check.mjs <url> [photo]
 * Runs a sample, pasted text and (optionally) a photo through the in-browser rules; prints each verdict
 * and saves screenshots (360 px) next to this script's output folder.
 */
import { chromium } from "playwright-core"

const url = process.argv[2] ?? "http://127.0.0.1:8765/"
const photo = process.argv[3]
const out = process.argv[4] ?? "static-space-shots"
// PW_CHANNEL= (empty) uses Playwright's own Chromium (`npx playwright-core install chromium-headless-shell`).
const channel = process.env.PW_CHANNEL ?? "msedge"
const browser = await chromium.launch(channel ? { channel } : {})
const page = await browser.newPage({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 })
const errors = []
page.on("pageerror", (e) => errors.push(String(e)))
page.on("console", (m) => m.type() === "error" && errors.push(m.text()))

async function verdict() {
  await page.waitForSelector("#result:not([hidden]) .verdict .label", { timeout: 240000 })
  return (await page.textContent("#result .verdict .label")).trim()
}

await page.goto(url)
await page.click(".sample >> nth=2") // sample cards start the check themselves
console.log("sample (chat-qa):", await verdict())
await page.screenshot({ path: `${out}/sample-bn.png`, fullPage: true })

await page.click("#lang-toggle")
await page.click("#tab-text")
await page.fill("#offer", "Alpha Demo Recruiting. Licence RL-D0142. Saudi Arabia electrician. Total cost 9,50,000 taka. Pay today, limited seats.")
await page.evaluate(() => (document.querySelector("#result").hidden = true))
await page.click("#go")
console.log("pasted text:", await verdict())
await page.screenshot({ path: `${out}/text-en.png`, fullPage: true })

if (photo) {
  await page.click("#tab-photo")
  await page.setInputFiles("#photo", photo)
  await page.evaluate(() => (document.querySelector("#result").hidden = true))
  const t = Date.now()
  await page.click("#go")
  console.log("photo:", await verdict(), `(${((Date.now() - t) / 1000).toFixed(1)} s incl. OCR model download)`)
  await page.screenshot({ path: `${out}/photo-en.png`, fullPage: true })
}
console.log("page errors:", errors.length ? errors : "none")
await browser.close()
