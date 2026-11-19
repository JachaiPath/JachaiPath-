/**
 * Renders the SYNTHETIC evaluation images (data/eval/images) and their exact
 * transcriptions (data/eval/truth) from data/eval/items.jsonl.
 *   node scripts/make-eval-images.mjs
 *
 * Each item with a "render" field is drawn as a social-media poster, a chat
 * screenshot or a printed letter, with the app's own fonts (correct Bangla
 * shaping, via the installed Microsoft Edge). "degrade" adds a slight tilt,
 * blur and heavy JPEG compression to imitate a phone photo. Every image
 * carries a "SYNTHETIC EVAL" footer, which is part of its truth text.
 * These are NOT real ads: real phone photos must be added to data/eval to
 * measure real-world OCR (see data/eval/README.md).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { chromium } from "playwright-core"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const evalDir = join(root, "..", "data", "eval")
mkdirSync(join(evalDir, "images"), { recursive: true })
mkdirSync(join(evalDir, "truth"), { recursive: true })

const font = (file) => readFileSync(join(root, "app/fonts", file)).toString("base64")
const css = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font("inter-latin-wght.woff2")}) format("woff2");font-weight:100 900}
@font-face{font-family:NotoBn;src:url(data:font/woff2;base64,${font("noto-sans-bengali-wght.woff2")}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:720px;min-height:600px}
body{font-family:NotoBn,Inter,sans-serif;color:#1c1e21;-webkit-font-smoothing:antialiased}
.ft{font:600 15px Inter;color:#777;margin-top:22px;letter-spacing:.06em}
.poster{background:#e9ebee;padding:26px}
.poster .card{background:#fff;border-radius:14px;padding:28px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.poster p{font:600 25px/1.6 NotoBn,Inter}.poster p:first-child{font:800 30px/1.4 NotoBn,Inter;color:#b3261e}
.chat{background:#eef1f4;padding:26px 22px}
.chat p{background:#fff;max-width:88%;padding:12px 16px;border-radius:16px;border-top-left-radius:4px;font:500 23px/1.55 NotoBn,Inter;margin-bottom:12px;box-shadow:0 1px 1px rgba(0,0,0,.08)}
.letter{background:#d9d6cf;padding:30px}
.letter .doc{background:#fffdf8;padding:34px 38px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.letter p{font:400 21px/1.7 Inter,NotoBn;margin-bottom:6px}.letter p:first-child{font:800 24px Inter,NotoBn;color:#1f3b63}
.degrade{transform:rotate(-1.4deg);filter:blur(.55px) contrast(.92)}
`
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const items = readFileSync(join(evalDir, "items.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
const browser = await chromium.launch({ channel: "msedge" })
const page = await browser.newPage({ viewport: { width: 720, height: 600 }, deviceScaleFactor: 1 })
let n = 0
for (const it of items) {
  if (!it.render) continue
  const footer = `SYNTHETIC EVAL ${it.id}`
  const lines = it.text.split("\n").map((l) => l.trim()).filter(Boolean)
  const ps = lines.map((l) => `<p>${esc(l)}</p>`).join("")
  const inner = { poster: `<div class="card">${ps}<div class="ft">${footer}</div></div>`,
                  chat: `${ps}<div class="ft">${footer}</div>`,
                  letter: `<div class="doc">${ps}<div class="ft">${footer}</div></div>` }[it.render.style]
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>` +
    `<body class="${it.render.style}"><div class="${it.render.degrade ? "degrade" : ""}">${inner}</div></body></html>`)
  await page.evaluate(() => document.fonts.ready)
  const png = await page.screenshot({ type: "png", fullPage: true })
  const img = sharp(png)
  await (it.render.degrade ? img.jpeg({ quality: 45 }) : img.jpeg({ quality: 85 })).toFile(join(evalDir, "images", `${it.id}.jpg`))
  writeFileSync(join(evalDir, "truth", `${it.id}.json`),
    JSON.stringify({ id: it.id, text: [...lines, footer].join("\n"), expected: it.expected, synthetic: true }, null, 2))
  n++
}
await browser.close()
console.log(`rendered ${n} synthetic eval images into data/eval/images`)
