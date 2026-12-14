/**
 * Fails (exit 1) if any user-facing copy uses words the product must never
 * say. Rule: only three verdict states, and never "fraud", "fake" or "scam"
 * about anyone. Runs before every build (npm "prebuild") and in `npm run check`.
 *
 * Scans: dictionaries, components, app routes and mock data.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
// Frontend copy, plus the API, seed data and the static Space, which also produce worker-facing text.
const DIRS = ["lib/i18n", "lib/samples.ts", "components", "app", "../api/app", "../data", "../deploy/static-space"]
const BANNED = [
  /\bfraud\w*/i,
  /\bfake\w*/i,
  /\bscam\w*/i,
  /প্রতারণা/,
  /প্রতারক/,
  /ভুয়া/,
  /জালিয়াতি/,
  /স্ক্যাম/,
  /ফ্রড/,
]
// Lines may opt out only to *name* the rule itself (e.g. in this script's docs).
const ALLOW_MARK = "copy-check: allow"

const files = []
const walk = (dir) => {
  if (statSync(dir).isFile()) return files.push(dir)
  for (const name of readdirSync(dir)) {
    if (name === "__pycache__" || name === "node_modules") continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(tsx?|mjs|json|py|txt)$/.test(name)) files.push(p)
  }
}
DIRS.forEach((d) => walk(join(root, d)))

const hits = []
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (line.includes(ALLOW_MARK)) return
      for (const re of BANNED) {
        const m = line.match(re)
        if (m) hits.push(`${relative(root, file)}:${i + 1}  "${m[0]}"  ${line.trim().slice(0, 90)}`)
      }
    })
}

if (hits.length) {
  console.error(`\n✖ Banned words found in ${hits.length} place(s):\n`)
  hits.forEach((h) => console.error("  " + h))
  console.error("\nUse the three verdict states and neutral wording instead.\n")
  process.exit(1)
}
console.log(`✓ copy check passed (${files.length} files)`)
