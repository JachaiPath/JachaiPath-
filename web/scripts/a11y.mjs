/**
 * Automated WCAG 2.2 A/AA scan (axe-core) of the main screens, both themes.
 *   node scripts/a11y.mjs http://localhost:3000
 * Automated checks catch roughly a third of issues; keyboard and screen-reader
 * passes are still needed (see docs/SECURITY.md, "Accessibility").
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { chromium } from "playwright-core"

const base = process.argv[2] ?? "http://localhost:3000"
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8")
const browser = await chromium.launch({ channel: "msedge" })
const api = await (await browser.newContext()).request
const id = (await (await api.post(`${base}/api/v1/checks`, { multipart: { sampleId: "sample-my-factory", consent: "true" } })).json()).checkId
await new Promise((r) => setTimeout(r, 1500))

const worker = ["/bn", "/bn/check", `/bn/check/${id}`, `/en/check/${id}/complaint`, `/bn/check/${id}/appeal`, "/bn/about", "/bn/coach", "/bn/coach/electrician", "/en/passport", "/bn/staff/sign-in"]
const staff = ["/en/officer", "/bn/officer/agencies", "/en/officer/network", "/en/officer/appeals", "/en/admin/users", "/en/admin/audit", "/en/admin/permissions"]
let total = 0
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme })
  await ctx.request.post(`${base}/api/v1/staff/auth/login`, { data: { email: "admin@demo.jachaipath.test", password: "Karnaphuli-River-2026" } })
  const page = await ctx.newPage()
  for (const path of [...worker, ...staff]) {
    await page.goto(base + path, { waitUntil: "networkidle" })
    await page.waitForTimeout(1200)
    await page.addScriptTag({ content: axe })
    const res = await page.evaluate(async () =>
      (await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })).violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(" "),
      }))
    )
    total += res.length
    for (const v of res) console.log(`${theme} ${path}  [${v.impact}] ${v.id} ×${v.nodes}: ${v.help} → ${v.target}`)
  }
  await ctx.close()
}
await browser.close()
console.log(total ? `\n✖ ${total} violation group(s)` : `✓ no axe violations on ${worker.length + staff.length} pages × 2 themes`)
process.exit(total ? 1 : 0)
