/**
 * End-to-end test of the whole product through the browser, against a running
 * web app (which proxies /api to the FastAPI backend).
 *   node scripts/e2e.mjs http://localhost:3000
 */
import { chromium } from "playwright-core"

const base = process.argv[2] ?? "http://localhost:3000"
const results = []
const check = (name, ok, extra = "") => {
  results.push(`${ok ? "✓" : "✖"} ${name}${extra ? ` (${extra})` : ""}`)
  if (!ok) console.error("FAILED:", name, extra)
}
const browser = await chromium.launch({ channel: "msedge", args: ["--use-fake-device-for-media-stream"] })

async function step(name, fn) {
  try {
    await fn()
  } catch (e) {
    check(name, false, String(e).split("\n")[0].slice(0, 160))
  }
}

// ---------------------------------------------------------------- worker
const worker = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" })
const page = await worker.newPage()
const consoleErrors = []
page.on("pageerror", (e) => consoleErrors.push(String(e)))

let checkUrl = ""
await step("sample check", async () => {
  await page.goto(`${base}/bn`, { waitUntil: "domcontentloaded" })
  await page.click('a[href="/bn/check?sample=sample-my-factory"]')
  await page.getByRole("button", { name: "বুঝেছি, শুরু করি" }).click()
  await page.waitForURL(/\/bn\/check\/[\w-]+$/, { timeout: 15000 })
  checkUrl = page.url()
  await page.getByRole("heading", { name: "উচ্চ ঝুঁকির লক্ষণ" }).waitFor({ timeout: 20000 })
  check("Malaysia sample → High-risk signals", true)
  check("licence not active shown", await page.getByText("লাইসেন্স সক্রিয় নয়").first().isVisible())
  check("evidence cards shown", (await page.getByText("খরচ বনাম সরকারি সীমা").count()) > 0)
  check("listen button present", await page.getByRole("button", { name: "বাংলায় শুনুন" }).isVisible())
  check("source line + demo label", (await page.getByText("ডেমো ডেটা").count()) > 0)
})

await step("complaint draft", async () => {
  await page.goto(`${checkUrl}/complaint`, { waitUntil: "domcontentloaded" })
  const body = page.locator("#c-body")
  await body.waitFor({ timeout: 15000 })
  const text = await body.inputValue()
  check("complaint draft built from evidence", text.includes("RL-D0377") && text.includes("লাইসেন্স সক্রিয় নয়"))
  check("helpline marked unverified", (await page.getByText("এই নম্বর/ঠিকানা এখনো যাচাই হয়নি").count()) > 0)
})

await step("appeal", async () => {
  await page.goto(`${checkUrl}/appeal`, { waitUntil: "domcontentloaded" })
  await page.getByLabel("টাকার অঙ্ক ভুল পড়া হয়েছে").click()
  await page.getByRole("button", { name: "আপিল পাঠান" }).click()
  const code = await page.locator("p.font-mono").first().textContent({ timeout: 10000 })
  check("appeal returns a reference code", /^AP-[A-Z0-9]{6}$/.test(code?.trim() ?? ""), code?.trim())
})

await step("paste text check", async () => {
  await page.goto(`${base}/en/check`, { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Paste text" }).click()
  await page.fill("#paste-text", "Alpha Demo Recruiting RL-D0142. Saudi Arabia electrician. Total cost 4,20,000 taka. Salary 1,500 riyal")
  await page.getByRole("button", { name: "Start the check" }).click()
  await page.getByRole("heading", { name: "High-risk signals" }).waitFor({ timeout: 20000 })
  check("pasted overcharge → High-risk signals", await page.getByText("Cost is above the legal limit").first().isVisible())
})

await step("blurry sample", async () => {
  await page.goto(`${base}/bn/check?sample=sample-blurry-permit`, { waitUntil: "domcontentloaded" })
  await page.getByRole("heading", { name: "যাচাই করা যায়নি", exact: true }).waitFor({ timeout: 20000 })
  check("blurry photo → Could not verify + what to do", await page.getByText("ছবিটি ঝাপসা, লেখা পড়া যায়নি").isVisible())
})

await step("offline result", async () => {
  await page.goto(checkUrl, { waitUntil: "networkidle" })
  await page.evaluate(async () => {
    await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Offline shell did not install")), 15000))])
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }))
    }
  })
  await worker.setOffline(true)
  try {
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.getByRole("heading", { name: "উচ্চ ঝুঁকির লক্ষণ" }).waitFor({ timeout: 10000 })
    check("saved result opens offline without caching its private URL", await page.evaluate(async () =>
      !(await caches.match(location.href))))
  } finally {
    await worker.setOffline(false)
  }
})

await step("delete my data", async () => {
  await page.goto(checkUrl, { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "আমার তথ্য মুছে দিন" }).click()
  const deletionPath = "**/api/v1/checks/" + checkUrl.split("/").pop()
  await page.route(deletionPath, (route) => route.request().method() === "DELETE"
    ? route.fulfill({ status: 503, body: "{}" }) : route.continue())
  const confirm = page.getByRole("button", { name: "হ্যাঁ, মুছে দিন" })
  await confirm.click()
  await page.getByRole("dialog").getByRole("alert").waitFor()
  check("failed deletion retains the result and allows retry", await confirm.isEnabled() && page.url() === checkUrl)
  await page.unroute(deletionPath)
  await confirm.click()
  await page.waitForURL(/\/bn$/, { timeout: 10000 })
  const r = await page.request.get(`${base}/api/v1/checks/${checkUrl.split("/").pop()}`)
  check("deleted check is gone (404)", r.status() === 404)
})

await step("coach", async () => {
  await page.goto(`${base}/bn/coach/electrician`, { waitUntil: "domcontentloaded" })
  await page.getByText("প্রশ্ন ১ / ১০").waitFor({ timeout: 15000 })
  await worker.grantPermissions(["microphone"])
  await page.getByRole("button", { name: "বলে উত্তর দিন" }).click()
  await page.getByRole("button", { name: "রেকর্ড শুরু করুন" }).click()
  const stop = page.getByRole("button", { name: "থামান", exact: true })
  await stop.waitFor()
  await page.waitForTimeout(350) // capture a short clip from Chromium's test microphone
  await stop.click()
  const answerPath = "**/api/v1/coach/trades/electrician/questions/el-01/answer"
  await page.route(answerPath, route => route.fulfill({ json: { chosen: 0, answer: 0, correct: true,
    transcript: "পরীক্ষার উত্তর", understood: true } }))
  await page.getByRole("button", { name: "লেখা তৈরি করুন" }).click()
  await page.getByText(/পরীক্ষার উত্তর/).waitFor()
  check("spoken transcript requires confirmation before scoring", await page.getByRole("button", { name: /বিদ্যুৎ বন্ধ/ }).isEnabled())
  await page.unroute(answerPath)
  await page.getByRole("button", { name: /বিদ্যুৎ বন্ধ করে নিশ্চিত হবেন/ }).click()
  check("coach gives instant feedback", await page.getByText("সঠিক উত্তর!").isVisible())
})

await step("passport + verify", async () => {
  await page.goto(`${base}/en/passport`, { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Get a demo credential" }).click()
  await page.getByRole("img", { name: "QR code" }).waitFor({ timeout: 15000 })
  check("credential issued with QR", true)
  const href = await page.getByRole("link", { name: "Open the verify page" }).getAttribute("href")
  const v = await worker.newPage()
  await v.goto(href, { waitUntil: "domcontentloaded" })
  await v.getByRole("heading", { name: "Signature valid" }).waitFor({ timeout: 15000 })
  check("verify page: signature valid in browser", true)
  check("only chosen fields shared", !(await v.getByText("Demo Worker").count()) && (await v.getByText("Electrician").count()) > 0)
  await v.getByRole("button", { name: /change one character/ }).click()
  await v.getByRole("heading", { name: "Signature invalid" }).waitFor({ timeout: 10000 })
  check("tampered credential: signature invalid", true)
})
check("no uncaught page errors (worker)", consoleErrors.length === 0, consoleErrors[0])
await worker.close()

// ---------------------------------------------------------------- staff
const staff = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const sp = await staff.newPage()
const staffErrors = []
sp.on("pageerror", (e) => staffErrors.push(String(e)))

async function signInAs(roleLabel) {
  await staff.clearCookies()
  await sp.goto(`${base}/en/staff/sign-in`, { waitUntil: "networkidle" })
  const row = sp.locator("li", { hasText: roleLabel }).first()
  await row.getByRole("button", { name: "Sign in as this" }).click()
  await sp.waitForURL(/\/en\/officer$/, { timeout: 60000 })
}

await step("officer", async () => {
  await signInAs("Officer")
  await sp.getByText("Checks run").waitFor({ timeout: 60000 })
  check("dashboard KPIs load", true)
  await sp.locator(".recharts-bar-rectangle").first().waitFor({ timeout: 15000 })
  check("trend chart renders", true)
  check("officer menu hides admin areas", (await sp.getByRole("link", { name: "Users" }).count()) === 0)
  await sp.goto(`${base}/en/officer/agencies`, { waitUntil: "domcontentloaded" })
  await sp.locator("tbody tr").first().waitFor({ timeout: 15000 })
  await sp.locator("tbody tr button").first().click()
  await sp.getByText("In the licence list").waitFor({ timeout: 10000 })
  check("agency drawer opens with licence source", true)
  await sp.getByRole("button", { name: "View evidence" }).first().click()
  await sp.getByText("Evidence record").first().waitFor({ timeout: 10000 })
  check("evidence drawer opens", true)
  await sp.keyboard.press("Escape")
  await sp.goto(`${base}/en/officer/network`, { waitUntil: "domcontentloaded" })
  await sp.locator("svg[data-graph] circle").first().waitFor({ timeout: 60000 })
  check("network graph renders", (await sp.locator("svg[data-graph] circle").count()) > 10)
  await sp.getByRole("button", { name: "List" }).click()
  check("network list view", (await sp.getByText(/Cluster 1/).count()) > 0)
  await sp.goto(`${base}/en/officer/appeals`, { waitUntil: "domcontentloaded" })
  await sp.getByText("Deciding appeals needs the Reviewer role.").first().waitFor({ timeout: 10000 })
  check("officer cannot decide appeals", true)
  const r = await sp.request.get(`${base}/api/v1/admin/users`)
  check("officer blocked from admin API (403)", r.status() === 403)
})

await step("staff navigation stays out of the offline cache", async () => {
  await staff.setOffline(true)
  try {
    await sp.reload({ waitUntil: "domcontentloaded" })
    check("signed-in page is excluded from offline cache", await sp.evaluate(async () =>
      !(await caches.match(location.href)) && !document.querySelector("textarea")))
  } finally {
    await staff.setOffline(false)
  }
})

await step("reviewer", async () => {
  await signInAs("Reviewer")
  await sp.goto(`${base}/en/officer/appeals`, { waitUntil: "domcontentloaded" })
  const card = sp.locator("li", { hasText: "Decide" }).first()
  await card.waitFor({ timeout: 10000 })
  await card.locator("textarea").fill("Checked the licence list; the result stands.")
  await card.getByRole("button", { name: "Send decision" }).click()
  await sp.getByText("Decision saved").waitFor({ timeout: 10000 })
  check("reviewer decides an appeal", true)
})

await step("data admin", async () => {
  await signInAs("Data Admin")
  await sp.goto(`${base}/en/admin/rules`, { waitUntil: "domcontentloaded" })
  await sp.getByText("Legal cost limits").first().waitFor({ timeout: 10000 })
  const firstRow = sp.locator("li").filter({ has: sp.getByRole("button", { name: "Edit" }) }).first()
  const version = Number((await firstRow.getByText(/^v\d+$/).textContent()).slice(1))
  await firstRow.getByRole("button", { name: "Edit" }).click()
  await sp.fill("#cn", "E2E test: no data change, new version")
  await sp.getByRole("button", { name: "Save" }).click()
  await sp.getByText("Saved").first().waitFor({ timeout: 10000 })
  await firstRow.getByText(`v${version + 1}`, { exact: true }).waitFor({ timeout: 10000 })
  check("data admin edits a rule row (new version)", true)
})

await step("super admin", async () => {
  await signInAs("Super Admin")
  await sp.goto(`${base}/en/admin/audit`, { waitUntil: "domcontentloaded" })
  await sp.getByText(/Hash chain intact/).waitFor({ timeout: 10000 })
  check("audit chain intact", true)
  check("audit shows rule edit with before/after", (await sp.getByText("rules.update").count()) > 0)
  await sp.goto(`${base}/en/admin/permissions`, { waitUntil: "domcontentloaded" })
  await sp.locator("table").waitFor({ timeout: 10000 })
  check("permission matrix", true)
  await sp.goto(`${base}/en/admin/users`, { waitUntil: "domcontentloaded" })
  await sp.getByText("officer@demo.jachaipath.test").waitFor({ timeout: 10000 })
  check("users list", true)
  const r = await sp.request.put(`${base}/api/v1/admin/rules/route_rules/RR-VISIT-VISA`, { data: {} })
  check("super admin cannot edit rules (403)", r.status() === 403)
})
check("no uncaught page errors (staff)", staffErrors.length === 0, staffErrors[0])

await browser.close()
console.log(results.join("\n"))
process.exit(results.some((r) => r.startsWith("✖")) ? 1 : 0)
