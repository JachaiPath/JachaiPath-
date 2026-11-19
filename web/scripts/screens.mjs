/**
 * Screenshot QA matrix: every path at 360px and 1440px, in Bangla and
 * English, light and dark. Also reports horizontal overflow, text that is
 * clipped by its box, tap targets under 48px (mobile) and console errors.
 *
 *   node scripts/screens.mjs http://localhost:3000 out-dir /path1 /path2 ...
 *   (paths without a language prefix; "/" means the home page)
 */
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright-core"

const [base = "http://localhost:3000", outDir = "screens", ...paths] = process.argv.slice(2)
const targets = paths.length ? paths : ["/"]
mkdirSync(outDir, { recursive: true })

const widths = [
  { w: 360, h: 780, mobile: true },
  { w: 1440, h: 900, mobile: false },
]
const langs = ["bn", "en"]
const themes = ["light", "dark"]

const browser = await chromium.launch({ channel: "msedge" })
const problems = []

for (const { w, h, mobile } of widths) {
  for (const theme of themes) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: 1,
      colorScheme: theme,
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: "reduce",
    })
    // Staff pages: sign in through the API first (JP_STAFF_EMAIL / JP_STAFF_PASSWORD)
    if (process.env.JP_STAFF_EMAIL) {
      await ctx.request.post(`${base}/api/v1/staff/auth/login`, {
        data: { email: process.env.JP_STAFF_EMAIL, password: process.env.JP_STAFF_PASSWORD },
      })
    }
    const page = await ctx.newPage()
    const errors = []
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)))
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)))

    for (const lang of langs) {
      for (const p of targets) {
        const url = `${base}/${lang}${p === "/" ? "" : p}`
        await page.goto(url, { waitUntil: "networkidle" })
        if (url.includes("#")) await page.reload({ waitUntil: "networkidle" })
        await page.waitForTimeout(Number(process.env.JP_SETTLE_MS ?? 400))
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(400)
        const slug = (p === "/" ? "home" : p.replace(/^\//, "").split("#")[0].replace(/[/?=&]/g, "_").slice(0, 60)) || "home"
        const file = join(outDir, `${slug}-${w}-${lang}-${theme}.png`)

        const report = await page.evaluate((isMobile) => {
          const out = []
          const doc = document.documentElement
          if (doc.scrollWidth > doc.clientWidth + 1)
            out.push(`horizontal overflow: ${doc.scrollWidth}px > ${doc.clientWidth}px`)
          for (const el of document.querySelectorAll("body *")) {
            const cs = getComputedStyle(el)
            if (cs.display === "none" || cs.visibility === "hidden" || el.closest("[aria-hidden=true]") || el.closest(".sr-only")) continue
            const clips = cs.overflow === "hidden" || cs.overflowX === "hidden" || cs.textOverflow === "ellipsis"
            if (clips && el.textContent.trim() && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0)
              out.push(`clipped text: <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 60)}"> "${el.textContent.trim().slice(0, 40)}"`)
            if (isMobile && el.matches("a[href], button, [role=button], input, select, textarea, [role=switch], [role=checkbox], [role=radio], [role=tab]")) {
              const box = el.getBoundingClientRect()
              // an absolutely positioned ::after with negative insets enlarges the hit area
              const after = getComputedStyle(el, "::after")
              const grow = (v) => (after.position === "absolute" && after.content !== "none" ? Math.max(0, -parseFloat(v) || 0) : 0)
              const r = { width: box.width + grow(after.left) + grow(after.right), height: box.height + grow(after.top) + grow(after.bottom) }
              if (box.width > 0 && (r.height < 47.5 || r.width < 23.5) && !el.closest(".sr-only") && !el.classList.contains("sr-only")) {
                // inline links inside running text are exempt (WCAG 2.5.8 inline exception);
                // small controls count their <label for> as the target when it is 48px tall
                const label = el.id ? document.querySelector('label[for="' + CSS.escape(el.id) + '"]') : null
                if (label && label.getBoundingClientRect().height >= 47.5) continue
                const inline = el.tagName === "A" && getComputedStyle(el).display === "inline"
                if (!inline)
                  out.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: <${el.tagName.toLowerCase()}> "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}"`)
              }
            }
          }
          return [...new Set(out)].slice(0, 15)
        }, mobile)
        // measure first: a full-page screenshot briefly resets mobile emulation (pointer: coarse)
        await page.screenshot({ path: file, fullPage: true })
        if (report.length || errors.length) {
          problems.push({ url, w, theme, report, errors: [...new Set(errors)].slice(0, 5) })
        }
        errors.length = 0
      }
    }
    await ctx.close()
  }
}
await browser.close()

if (!problems.length) console.log(`✓ ${targets.length} path(s) × 8 combinations: no overflow, clipping, small targets or console errors`)
for (const p of problems) {
  console.log(`\n${p.url} @${p.w} ${p.theme}`)
  p.report.forEach((r) => console.log("  - " + r))
  p.errors.forEach((e) => console.log("  ! console: " + e))
}
