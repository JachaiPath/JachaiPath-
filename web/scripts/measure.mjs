/**
 * Measures what a first visit downloads: JS, CSS and fonts referenced by a
 * page's HTML, in raw and gzip bytes.
 *   node scripts/measure.mjs http://localhost:3000 /bn /en/design
 * Budget: 150 KB gzip of JavaScript for worker pages.
 */
import { gzipSync } from "node:zlib"

const [base = "http://localhost:3000", ...paths] = process.argv.slice(2)
const BUDGET_JS = 150 * 1024
let failed = false

for (const path of paths.length ? paths : ["/bn"]) {
  const html = await (await fetch(base + path)).text()
  const urls = new Set()
  // nomodule scripts (legacy polyfills) are never fetched by modern browsers
  for (const m of html.matchAll(/<script([^>]*)src="([^"]+)"([^>]*)>/g)) if (!/nomodule/i.test(m[1] + m[3])) urls.add(m[2])
  for (const m of html.matchAll(/<link[^>]+href="([^"]+\.(?:css|woff2))"/g)) urls.add(m[1])
  const totals = { js: [0, 0], css: [0, 0], font: [0, 0] }
  for (const u of urls) {
    const buf = Buffer.from(await (await fetch(new URL(u, base))).arrayBuffer())
    const kind = u.endsWith(".css") ? "css" : u.endsWith(".woff2") ? "font" : "js"
    totals[kind][0] += buf.length
    totals[kind][1] += kind === "font" ? buf.length : gzipSync(buf).length
  }
  // fonts are pulled in by the CSS (unicode-range: only scripts the page shows)
  for (const u of [...urls].filter((x) => x.endsWith(".css"))) {
    const css = await (await fetch(new URL(u, base))).text()
    for (const m of css.matchAll(/url\(([^)]+\.woff2)\)/g)) {
      const buf = Buffer.from(await (await fetch(new URL(m[1].replace(/["']/g, ""), new URL(u, base)))).arrayBuffer())
      totals.font[0] += buf.length
    }
  }
  const htmlGz = gzipSync(Buffer.from(html)).length
  const kb = (n) => (n / 1024).toFixed(1) + " KB"
  const ok = totals.js[1] <= BUDGET_JS
  if (!ok) failed = true
  console.log(
    `${path}\n  HTML ${kb(htmlGz)} gz\n  JS   ${kb(totals.js[1])} gz (${kb(totals.js[0])} raw) ${ok ? "✓ within" : "✖ over"} 150 KB budget\n  CSS  ${kb(totals.css[1])} gz\n  Fonts (all faces in CSS) ${kb(totals.font[0])}`
  )
}
process.exit(failed ? 1 : 0)
