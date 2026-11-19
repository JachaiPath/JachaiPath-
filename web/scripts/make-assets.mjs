/**
 * Generates app icons and the four DEMO sample-offer images.
 *   node scripts/make-assets.mjs
 *
 * Sample images are rendered from HTML with the app's own fonts (via the
 * locally installed Microsoft Edge, through playwright-core) and saved as
 * WebP. Everything in them is fictional and watermarked "নমুনা · SAMPLE":
 * agency names contain "Demo", licence numbers use the made-up "RL-D" prefix,
 * phone numbers use the 010 prefix.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { chromium } from "playwright-core"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const out = (p) => join(root, "public", p)
mkdirSync(out("icons"), { recursive: true })
mkdirSync(out("samples"), { recursive: true })

/* ---------------------------------------------------------------- icons */
const PRIMARY = "#1C56A6"
const glyph = (scale = 1) => {
  // road mark drawn on a 32x32 grid, optionally shrunk toward the centre
  const t = (x) => 16 + (x - 16) * scale
  return `
  <path d="M${t(9)} ${t(26.5)} ${t(14.2)} ${t(6.5)}M${t(23)} ${t(26.5)} ${t(17.8)} ${t(6.5)}"
        stroke="#fff" stroke-width="${2.6 * scale}" stroke-linecap="round" fill="none"/>
  <path d="M16 ${t(25.5)}v${-3.2 * scale}M16 ${t(18.6)}v${-2.6 * scale}M16 ${t(12.6)}v${-2 * scale}"
        stroke="#fff" stroke-width="${2.2 * scale}" stroke-linecap="round" fill="none"/>`
}
const roundedIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="8" fill="${PRIMARY}"/>${glyph(1)}</svg>`
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" fill="${PRIMARY}"/>${glyph(scale)}</svg>`

writeFileSync(out("icons/icon.svg"), roundedIcon)
await sharp(Buffer.from(roundedIcon), { density: 1200 }).resize(192, 192).png().toFile(out("icons/icon-192.png"))
await sharp(Buffer.from(roundedIcon), { density: 1200 }).resize(512, 512).png().toFile(out("icons/icon-512.png"))
// maskable: content inside the 80% safe zone
await sharp(Buffer.from(fullBleed(0.72)), { density: 1200 }).resize(512, 512).png().toFile(out("icons/icon-maskable-512.png"))
await sharp(Buffer.from(fullBleed(0.85)), { density: 1200 }).resize(180, 180).png().toFile(out("icons/apple-touch-icon.png"))

// favicon.ico = ICO container around a 32px PNG
const png32 = await sharp(Buffer.from(roundedIcon), { density: 600 }).resize(32, 32).png().toBuffer()
const header = Buffer.alloc(22)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(1, 4) // count
header.writeUInt8(32, 6) // width
header.writeUInt8(32, 7) // height
header.writeUInt8(0, 8) // palette
header.writeUInt8(0, 9) // reserved
header.writeUInt16LE(1, 10) // planes
header.writeUInt16LE(32, 12) // bpp
header.writeUInt32LE(png32.length, 14) // size
header.writeUInt32LE(22, 18) // offset
writeFileSync(out("favicon.ico"), Buffer.concat([header, png32]))
console.log("icons written")

/* -------------------------------------------------------------- samples */
const font = (file) => readFileSync(join(root, "app/fonts", file)).toString("base64")
const fontCss = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font("inter-latin-wght.woff2")}) format("woff2");font-weight:100 900}
@font-face{font-family:NotoBn;src:url(data:font/woff2;base64,${font("noto-sans-bengali-wght.woff2")}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:720px;height:900px;overflow:hidden}
body{font-family:Inter,NotoBn,sans-serif;color:#1c1e21;-webkit-font-smoothing:antialiased}
.wm{position:fixed;inset:-200px;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;gap:90px 70px;transform:rotate(-24deg);pointer-events:none;z-index:9}
.wm span{font:800 46px NotoBn,Inter,sans-serif;color:rgba(200,30,30,.16);white-space:nowrap;letter-spacing:.02em}
`
const watermark = `<div class="wm">${Array.from({ length: 24 }, () => "<span>নমুনা · SAMPLE</span>").join("")}</div>`

const samples = {
  "social-post-sa": `
<style>
body{background:#e9ebee;padding:28px}
.card{background:#fff;border-radius:14px;padding:26px;height:100%;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.hd{display:flex;gap:14px;align-items:center}
.av{width:58px;height:58px;border-radius:50%;background:#2d6a4f;color:#fff;display:flex;align-items:center;justify-content:center;font:700 22px Inter}
.nm{font:700 22px Inter,NotoBn}.sub{font:400 17px NotoBn,Inter;color:#65676b;margin-top:2px}
.tx{font:500 23px/1.6 NotoBn,Inter;margin-top:20px}
.hl{font:800 31px/1.4 NotoBn,Inter;color:#b3261e;margin-top:6px}
.banner{margin-top:18px;border-radius:12px;background:linear-gradient(#f4a259,#e76f51);height:200px;display:flex;flex-direction:column;justify-content:center;padding:0 28px;color:#fff}
.banner b{font:800 40px Inter}.banner i{font:600 24px NotoBn;font-style:normal;margin-top:4px}
ul{list-style:none;margin-top:18px}li{font:500 22px/1.75 NotoBn,Inter}
.ft{margin-top:20px;border-top:1px solid #ddd;padding-top:14px;font:500 18px NotoBn,Inter;color:#65676b}
</style>
<div class="card">
 <div class="hd"><div class="av">AD</div><div><div class="nm">Alpha Demo Recruiting</div><div class="sub">আলফা ডেমো রিক্রুটিং · ২ দিন আগে · বিজ্ঞাপন</div></div></div>
 <div class="hl">সৌদি আরবে ইলেকট্রিশিয়ান নিয়োগ চলছে!</div>
 <div class="banner"><b>SAUDI ARABIA</b><i>ইলেকট্রিশিয়ান · কনস্ট্রাকশন সাইট</i></div>
 <ul>
  <li>বেতন: ১,৫০০ সৌদি রিয়াল + থাকা-খাওয়া</li>
  <li>মোট খরচ: ১,৬০,০০০ টাকা</li>
  <li>চুক্তি: ২ বছর · ওয়ার্ক ভিসা</li>
  <li>লাইসেন্স নং: RL-D0142</li>
  <li>যোগাযোগ: ০১০০০-০০০১২৩</li>
 </ul>
 <div class="ft">লাইক ১২০ · কমেন্ট ৩৪ · শেয়ার ১৮</div>
</div>`,

  "offer-letter-my": `
<style>
body{background:#d9d6cf;padding:30px 34px}
.doc{background:#fffdf8;height:100%;padding:34px 40px;box-shadow:0 2px 8px rgba(0,0,0,.18);transform:rotate(-.6deg)}
.lh{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px double #1f3b63;padding-bottom:12px}
.lh b{font:800 25px Inter;color:#1f3b63;letter-spacing:.02em}.lh small{display:block;font:500 15px Inter;color:#444;margin-top:4px}
.dt{font:500 15px Inter;color:#444;text-align:right}
h1{font:800 23px Inter;text-align:center;margin:24px 0 18px;letter-spacing:.08em}
p{font:400 17px/1.65 Inter;margin-bottom:10px}
table{width:100%;border-collapse:collapse;margin:8px 0 16px}
td{font:400 17px Inter;padding:7px 4px;border-bottom:1px solid #e3ded3;vertical-align:top}td:first-child{width:44%;color:#555}
.em{font-weight:700;color:#8b1a1a}
.sig{margin-top:26px;display:flex;justify-content:space-between;font:400 15px Inter;color:#444}
.sig div{border-top:1px solid #777;padding-top:6px;width:42%}
</style>
<div class="doc">
 <div class="lh"><div><b>BETA DEMO OVERSEAS LTD.</b><small>Recruiting Licence No. RL-D0377 · Dhaka</small></div><div class="dt">Ref: BDO/MY/1129<br/>Date: 02 November 2026</div></div>
 <h1>OFFER OF EMPLOYMENT</h1>
 <p>We are pleased to offer you the following position with our client company in Malaysia.</p>
 <table>
  <tr><td>Position</td><td>Production Operator (Factory)</td></tr>
  <tr><td>Country</td><td>Malaysia</td></tr>
  <tr><td>Basic salary</td><td>MYR 1,700 per month</td></tr>
  <tr><td>Contract period</td><td>3 years</td></tr>
  <tr><td>Service charge to agency</td><td class="em">BDT 4,50,000 (cash only)</td></tr>
 </table>
 <p class="em">Pay 50% within 3 days to confirm your seat. Limited seats available.</p>
 <p>Passport, medical report and photos must be submitted at our office.</p>
 <div class="sig"><div>Authorised signatory</div><div>Candidate</div></div>
</div>`,

  "chat-qa": `
<style>
body{background:#eef1f4;font-family:NotoBn,Inter}
.top{background:#33475b;color:#fff;padding:26px 28px;display:flex;gap:16px;align-items:center}
.av{width:52px;height:52px;border-radius:50%;background:#8aa1b8;display:flex;align-items:center;justify-content:center;font:700 20px NotoBn}
.top b{font:700 23px NotoBn}.top small{display:block;font:400 16px NotoBn;opacity:.8}
.msgs{padding:26px 24px;display:flex;flex-direction:column;gap:16px}
.m{max-width:82%;padding:14px 18px;border-radius:16px;font:500 22px/1.6 NotoBn,Inter;box-shadow:0 1px 1px rgba(0,0,0,.08)}
.in{background:#fff;align-self:flex-start;border-top-left-radius:4px}
.out{background:#d6e6f7;align-self:flex-end;border-top-right-radius:4px}
.t{display:block;font:400 14px Inter;color:#777;text-align:right;margin-top:4px}
</style>
<div class="top"><div class="av">এ</div><div><b>এজেন্ট ভাই</b><small>অনলাইন</small></div></div>
<div class="msgs">
 <div class="m in">ভাই, কাতারে ড্রাইভার ভিসা আছে। বেতন ২,০০০ রিয়াল।<span class="t">10:42</span></div>
 <div class="m in">এখন ভিজিট ভিসায় যাবেন, ওখানে গিয়ে কাজের ভিসা হয়ে যাবে।<span class="t">10:42</span></div>
 <div class="m out">খরচ কত লাগবে?<span class="t">10:45</span></div>
 <div class="m in">৩,৫০,০০০ টাকা। আজকেই ৫০,০০০ টাকা মোবাইল ব্যাংকিংয়ে পাঠান, সিট বুক হবে।<span class="t">10:46</span></div>
 <div class="m in">কাউকে বলবেন না, সিট কম। ০১০০০-০০০৪৫৬<span class="t">10:46</span></div>
</div>`,

  "permit-blurry": `
<style>
body{background:#6b5d4f;display:flex;align-items:center;justify-content:center}
.wrap{filter:blur(4.2px) contrast(.85) brightness(1.05);transform:rotate(-7deg) scale(1.02)}
.card{width:600px;height:760px;background:#f3efe4;border-radius:10px;padding:34px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
h1{font:800 32px Inter;letter-spacing:.12em;color:#3b4a5a;text-align:center}
.sub{font:600 18px Inter;text-align:center;color:#6b7280;margin-top:6px}
.row{display:flex;gap:24px;margin-top:30px}
.ph{width:170px;height:210px;background:#c9c2b2;border-radius:6px}
.f{flex:1}.f div{height:16px;background:#b9b2a3;border-radius:4px;margin:12px 0 22px}
.f span{font:600 16px Inter;color:#555}
.long div{height:14px;background:#c4bdae;border-radius:4px;margin:18px 0}
.glare{position:fixed;inset:0;background:radial-gradient(circle at 70% 25%,rgba(255,255,255,.55),transparent 45%)}
</style>
<div class="wrap"><div class="card">
 <h1>WORK PERMIT</h1><div class="sub">Employment Pass · No. ███████</div>
 <div class="row"><div class="ph"></div><div class="f"><span>Name</span><div></div><span>Employer</span><div></div><span>Valid until</span><div></div></div></div>
 <div class="long"><div></div><div></div><div style="width:70%"></div><div></div><div style="width:55%"></div></div>
</div></div><div class="glare"></div>`,
}

const browser = await chromium.launch({ channel: "msedge" })
const page = await browser.newPage({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 1 })
for (const [name, body] of Object.entries(samples)) {
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}</style></head><body>${body}${watermark}</body></html>`)
  await page.evaluate(() => document.fonts.ready)
  const png = await page.screenshot({ type: "png" })
  await sharp(png).webp({ quality: 74 }).toFile(out(`samples/${name}.webp`))
  console.log("sample", name)
}
await browser.close()
