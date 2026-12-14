// JachaiPath light demo: the server's rules (Python) run in the browser with Pyodide; photos are read
// in the browser with tesseract.js. Nothing is uploaded. The look follows the app (web/): same tokens,
// same wording, same verdict and evidence layout.
// Text from an offer is untrusted: it is only ever inserted with textContent, never as HTML.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.mjs";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js";

// Wording is taken from the app's dictionaries (web/lib/i18n) wherever the app has the same text.
const T = {
  bn: {
    skip: "মূল অংশে যান", brand: "যাচাইপথ", themeDark: "গাঢ় রং", themeLight: "হালকা রং",
    demoLabel: "ডেমো ডেটা:", demoBody: "এজেন্সি ও লাইসেন্স নম্বরগুলো কাল্পনিক। যাচাই আপনার ব্রাউজারেই চলে; লেখা বা ছবি কোথাও পাঠানো হয় না।",
    promise: "টাকা দেওয়ার আগে চাকরির অফার যাচাই করুন",
    sub: "অফারের লেখা পেস্ট করুন বা ছবি দিন। এজেন্সির লাইসেন্স, খরচের সরকারি সীমা, যাত্রাপথ আর চাপ দেওয়ার ভাষা দেখে সিদ্ধান্ত নিন।",
    cta: "অফার যাচাই করুন", howDecides: "কীভাবে সিদ্ধান্ত নেওয়া হয়", trustTitle: "আপনার নিরাপত্তা",
    trustFreeT: "সম্পূর্ণ বিনামূল্যে", trustFreeB: "যাচাই করতে কোনো টাকা লাগে না, কখনো লাগবে না।",
    trustIdT: "অ্যাকাউন্ট লাগে না", trustIdB: "লগইন ছাড়াই যাচাই করুন। ফোন, আইডি ও পাসপোর্ট নম্বর নিজে থেকেই ঢেকে দেওয়া হয়।",
    trustLocalT: "কিছুই পাঠানো হয় না", trustLocalB: "লেখা আর ছবি আপনার ফোন বা কম্পিউটারেই পড়া হয়। কোনো সার্ভারে যায় না।",
    checkTitle: "অফার যাচাই করুন", checkLead: "চাকরির বিজ্ঞাপন, অফার লেটার বা মেসেজের লেখা পেস্ট করুন, অথবা একটি ছবি দিন।",
    tabText: "লেখা পেস্ট করুন", tabPhoto: "ছবি দিন", pasteLabel: "বিজ্ঞাপন বা মেসেজের লেখা", pastePlaceholder: "এখানে লেখা পেস্ট করুন…",
    choosePhoto: "ছবি বেছে নিন", dropHere: "অথবা ছবি এখানে টেনে আনুন", change: "অন্য ছবি বেছে নিন",
    photoHint: "পরিষ্কার, সোজা করে তোলা ছবি সবচেয়ে ভালো পড়া যায়। ছবি এখানেই পড়া হয়, কোথাও পাঠানো হয় না।",
    start: "যাচাই শুরু করুন", engineLoading: "যাচাইয়ের নিয়ম লোড হচ্ছে…", engineReady: "প্রস্তুত · নিয়মগুলো আপনার ব্রাউজারেই চলবে",
    engineFailed: "নিয়ম লোড করা যায়নি। ইন্টারনেট সংযোগ দেখে পেজটি আবার লোড করুন।",
    needText: "কিছু লেখা পেস্ট করুন।", needPhoto: "একটি ছবি বেছে নিন।", notImage: "এটি ছবি নয়। একটি ছবি বেছে নিন।",
    loading: "যাচাইয়ের নিয়ম লোড হচ্ছে। প্রথমবার একটু সময় লাগে…", reading: "ছবির লেখা পড়া হচ্ছে… (প্রথমবার ভাষার ফাইল নামাতে একটু সময় লাগে)",
    checking: "যাচাই করা হচ্ছে…", done: "যাচাই শেষ। ফলাফল নিচে।", failed: "কিছু একটা ভুল হয়েছে। পেজটি আবার লোড করে চেষ্টা করুন।",
    samplesTitle: "নমুনা অফার দিয়ে দেখুন", samplesBody: "এগুলো বানানো নমুনা। কোনো আসল এজেন্সি নয়।", trySample: "এটি যাচাই করুন",
    howTitle: "কীভাবে সিদ্ধান্ত নেওয়া হয়",
    how1T: "ফলাফল মাত্র তিনটি", how1B: "তথ্য মিলেছে, যাচাই করা যায়নি, অথবা উচ্চ ঝুঁকির লক্ষণ। কোনো এজেন্সিকে আমরা দোষী বলি না।",
    how2T: "লেখা নিয়মই সিদ্ধান্ত নেয়", how2B: "প্রতিটি কারণ একটি লেখা নিয়ম থেকে আসে, সাথে উৎস ও তারিখ দেখানো হয়।",
    how3T: "অনুমান নয়", how3B: "কিছু পড়া বা মেলানো না গেলে ফলাফল হয় “যাচাই করা যায়নি”, সাথে কী বাকি আছে তা।",
    lightDemo: "এটি হালকা ডেমো: নিয়মগুলো আপনার ব্রাউজারে চলে। পুরো অ্যাপে ভাষা-মডেল, বাংলায় পড়ে শোনানো, অভিযোগের খসড়া, আপিল ও কর্মকর্তাদের অংশ আছে। কোনো সিদ্ধান্তের আগে সরকারি উৎসে নিজে যাচাই করুন। হটলাইন ১৬১৩৫ (উৎস এখনো যাচাই হয়নি)।",
    footFree: "যাচাইপথ সবসময় বিনামূল্যে।", footNotGov: "যাচাইপথ একটি হ্যাকাথন প্রকল্প। এটি সরকারি সেবা নয়।",
    footDemo: "এখানে দেখানো সব তথ্য ডেমো ডেটা, আসল রেকর্ড নয়। ব্রাউজারে চলে Pyodide ও tesseract.js দিয়ে।",
    channel: { social_post: "সামাজিক মাধ্যমের পোস্ট", offer_letter: "অফার লেটার", chat_message: "চ্যাট মেসেজ", visa_document: "ভিসা বা ওয়ার্ক পারমিটের ছবি" },
    // result
    heading: "ফলাফল", from: { sample: "নমুনা", text: "পেস্ট করা লেখা", photo: "আপনার ছবি" },
    verdict: {
      verified: ["তথ্য মিলেছে", "আমরা যা যা যাচাই করেছি, সব মিলেছে।"],
      could_not_verify: ["যাচাই করা যায়নি", "কিছু তথ্য পড়া বা মেলানো যায়নি। নিচে দেখুন কী বাকি আছে।"],
      high_risk: ["উচ্চ ঝুঁকির লক্ষণ", "এই অফারে ঝুঁকির লক্ষণ পাওয়া গেছে। টাকা দেওয়ার আগে নিচের তথ্য দেখুন।"],
    },
    found: "যা পাওয়া গেছে", missing: "যা যাচাই করা যায়নি", whatToDo: "আপনি যা করতে পারেন:", notes: "আরও তথ্য",
    read: "অফারে যা পড়া হয়েছে", clear: "স্পষ্ট", unclear: "অস্পষ্ট", notFound: "পাওয়া যায়নি",
    fields: { agency_name: "এজেন্সির নাম", licence_number: "লাইসেন্স নম্বর", country: "দেশ", job: "কাজ", salary: "বেতন",
      fee_bdt: "চাওয়া খরচ", visa_type: "ভিসার ধরন", contact_channel: "যোগাযোগ" },
    evidence: "প্রমাণ",
    status: { ok: "ঠিক আছে", warning: "ঝুঁকির লক্ষণ", missing: "যাচাই করা যায়নি", skipped: "করা যায়নি" },
    licence: { title: "এজেন্সির লাইসেন্স", inList: "তালিকায় যা আছে", number: "লাইসেন্স নম্বর", status: "অবস্থা", district: "অফিস",
      byNumber: "লাইসেন্স নম্বর দিয়ে মিলানো হয়েছে", byName: "শুধু নাম দিয়ে মিল, নিশ্চিত নয়",
      none: "অফারে লাইসেন্স নম্বর পাওয়া যায়নি।", notInList: "এই নম্বর তালিকায় নেই।" },
    cost: { title: "খরচ বনাম সরকারি সীমা", asked: "অফারে চাওয়া খরচ", limit: "সরকারি সীমা", noLimit: "এই দেশের সীমা তালিকায় নেই",
      over: "সীমার চেয়ে {amount} বেশি ({multiple} গুণ)", within: "সীমার মধ্যে", noFee: "অফারে মোট খরচ লেখা নেই।",
      wagesTitle: "খরচ তুলতে কত মাসের বেতন লাগবে", wagesThis: "এই অফারের খরচ", wagesLegal: "সরকারি সীমার খরচ", months: "{n} মাস" },
    route: { title: "যাত্রাপথ ও ভিসা", none: "{n}টি নিয়মের কোনোটির সাথে মেলেনি।", matched: "অফারে লেখা: {words}" },
    wording: { title: "বিজ্ঞাপনের ভাষা", score: "চাপের ভাষার স্কোর: {score} (উচ্চ সীমা {high})",
      low: "চাপ দেওয়ার মতো ভাষা পাওয়া যায়নি।", medium: "কিছু চাপের ভাষা আছে।", high: "অনেক চাপের ভাষা আছে।" },
    source: "উৎস", dataDate: "তথ্যের তারিখ", unverified: "উৎস এখনো যাচাই হয়নি", demoTag: "ডেমো",
    record: "পড়া লেখা (ব্যক্তিগত নম্বর ঢাকা)", redactions: "ঢেকে দেওয়া: ফোন {phones}, আইডি {ids}, পাসপোর্ট {passports}",
    nextTitle: "এখন কী করবেন", nextBody: "টাকা দেওয়ার আগে লাইসেন্স ও খরচ সরকারি উৎসে নিজে মিলিয়ে নিন। পুরো অ্যাপে এই ফলাফল থেকে অভিযোগের খসড়া তৈরি ও আপিল করা যায়।",
    newCheck: "আরেকটি অফার যাচাই করুন", taka: "টাকা",
  },
  en: {
    skip: "Skip to main content", brand: "JachaiPath", themeDark: "Dark theme", themeLight: "Light theme",
    demoLabel: "Demo data:", demoBody: "agencies and licence numbers are fictional. The check runs in your browser; no text or photo is sent anywhere.",
    promise: "Check a job offer before you pay anyone",
    sub: "Paste the offer text or add a photo. See what the agency licence, the legal cost limit, the route and the wording tell you.",
    cta: "Check an offer", howDecides: "How decisions are made", trustTitle: "Your safety",
    trustFreeT: "Always free", trustFreeB: "Checking costs nothing, and it never will.",
    trustIdT: "No account needed", trustIdB: "Check without signing in. Phone, ID and passport numbers are covered automatically.",
    trustLocalT: "Nothing is uploaded", trustLocalB: "Text and photos are read on your phone or computer. Nothing goes to a server.",
    checkTitle: "Check an offer", checkLead: "Paste the text of a job ad, offer letter or message, or add a photo.",
    tabText: "Paste text", tabPhoto: "Add a photo", pasteLabel: "Text of the ad or message", pastePlaceholder: "Paste the text here…",
    choosePhoto: "Choose a photo", dropHere: "or drag a photo here", change: "Choose another photo",
    photoHint: "A clear, straight photo reads best. The photo is read here and not sent anywhere.",
    start: "Start the check", engineLoading: "Loading the checking rules…", engineReady: "Ready · the rules run in your browser",
    engineFailed: "The rules couldn't load. Check your connection and reload the page.",
    needText: "Paste some text.", needPhoto: "Choose a photo.", notImage: "That isn't an image. Choose a photo.",
    loading: "Loading the checking rules. This takes a moment the first time…", reading: "Reading the text in the photo… (the language files take a moment the first time)",
    checking: "Checking…", done: "Check finished. The result is below.", failed: "Something went wrong. Reload the page and try again.",
    samplesTitle: "Try a sample offer", samplesBody: "These are made-up samples, not real agencies.", trySample: "Check this one",
    howTitle: "How decisions are made",
    how1T: "Only three results", how1B: "Verified, Could not verify, or High-risk signals. We never call an agency guilty of anything.",
    how2T: "Written rules decide", how2B: "Every reason comes from a written rule and shows its source and date.",
    how3T: "No guessing", how3B: "If something can't be read or matched, the result is “Could not verify”, with what is missing.",
    lightDemo: "This is the light demo: the rules run in your browser. The full app adds a language model, Bangla read-aloud, complaint drafts, appeals and a staff area. Before deciding anything, check the official source yourself. Hotline 16135 (source not yet verified).",
    footFree: "JachaiPath is always free.", footNotGov: "JachaiPath is a hackathon project. It is not a government service.",
    footDemo: "Everything shown here is demo data, not real records. Runs in your browser with Pyodide and tesseract.js.",
    channel: { social_post: "Social media post", offer_letter: "Offer letter", chat_message: "Chat message", visa_document: "Visa or work permit photo" },
    heading: "Result", from: { sample: "Sample", text: "Pasted text", photo: "Your photo" },
    verdict: {
      verified: ["Verified", "Everything we checked matched."],
      could_not_verify: ["Could not verify", "Some details couldn't be read or matched. See what's missing below."],
      high_risk: ["High-risk signals", "We found warning signs in this offer. Read the details below before you pay any money."],
    },
    found: "What we found", missing: "What we couldn't verify", whatToDo: "What you can do:", notes: "More information",
    read: "What we read in the offer", clear: "Clear", unclear: "Unclear", notFound: "Not found",
    fields: { agency_name: "Agency name", licence_number: "Licence number", country: "Country", job: "Job", salary: "Salary",
      fee_bdt: "Cost asked", visa_type: "Visa type", contact_channel: "Contact" },
    evidence: "Evidence",
    status: { ok: "OK", warning: "Warning sign", missing: "Could not verify", skipped: "Not done" },
    licence: { title: "Agency licence", inList: "In the licence list", number: "Licence number", status: "Status", district: "Office",
      byNumber: "Matched by licence number", byName: "Matched by name only, not certain",
      none: "No licence number was found in the offer.", notInList: "This number is not in the list." },
    cost: { title: "Cost against the legal limit", asked: "Cost asked in the offer", limit: "Legal limit", noLimit: "No limit on file for this country",
      over: "{amount} above the limit ({multiple} times)", within: "Within the limit", noFee: "The offer doesn't state a total cost.",
      wagesTitle: "Months of wages needed to pay back the cost", wagesThis: "This offer's cost", wagesLegal: "Cost at the legal limit", months: "{n} months" },
    route: { title: "Route and visa", none: "None of the {n} route rules matched.", matched: "The offer says: {words}" },
    wording: { title: "Wording of the ad", score: "Pressure wording score: {score} (high from {high})",
      low: "No pressure wording found.", medium: "Some pressure wording.", high: "A lot of pressure wording." },
    source: "Source", dataDate: "Data date", unverified: "Source not yet verified", demoTag: "Demo",
    record: "Text read (personal numbers covered)", redactions: "Covered: phone {phones}, ID {ids}, passport {passports}",
    nextTitle: "What to do now", nextBody: "Before you pay, check the licence and the cost against the official source yourself. In the full app you can draft a complaint or appeal from this result.",
    newCheck: "Check another offer", taka: "Tk",
  },
};

// The sample cards, as in the app (web/lib/samples.ts).
const SAMPLE_META = {
  "sample-sa-electrician": { channel: "social_post", title: { bn: "সৌদি আরব · ইলেকট্রিশিয়ান", en: "Saudi Arabia · Electrician" },
    alt: { bn: "সামাজিক মাধ্যমের একটি নমুনা পোস্ট: সৌদি আরবে ইলেকট্রিশিয়ান নিয়োগ, খরচ ১,৬০,০০০ টাকা।", en: "Sample social media post: electricians wanted for Saudi Arabia, cost Tk 160,000." } },
  "sample-my-factory": { channel: "offer_letter", title: { bn: "মালয়েশিয়া · কারখানা শ্রমিক", en: "Malaysia · Factory worker" },
    alt: { bn: "নমুনা অফার লেটার: মালয়েশিয়ায় কারখানা শ্রমিক, সার্ভিস চার্জ ৪,৫০,০০০ টাকা।", en: "Sample offer letter: factory worker in Malaysia, service charge Tk 450,000." } },
  "sample-qa-driver": { channel: "chat_message", title: { bn: "কাতার · গাড়িচালক", en: "Qatar · Driver" },
    alt: { bn: "নমুনা চ্যাট মেসেজ: ভিজিট ভিসায় কাতারে গাড়িচালকের চাকরি, এখনই টাকা পাঠাতে বলা হয়েছে।", en: "Sample chat message: driver job in Qatar on a visit visa, asking for money to be sent now." } },
  "sample-blurry-permit": { channel: "visa_document", title: { bn: "ঝাপসা ছবি · ওয়ার্ক পারমিট", en: "Blurry photo · Work permit" },
    alt: { bn: "একটি ওয়ার্ক পারমিটের ঝাপসা নমুনা ছবি, লেখা পড়া যায় না।", en: "A blurry sample photo of a work permit; the text can't be read." } },
};
const FIELD_ORDER = ["agency_name", "licence_number", "country", "job", "salary", "fee_bdt", "visa_type", "contact_channel"];
const VERDICT_ICON = { verified: "i-check", could_not_verify: "i-help", high_risk: "i-alert" };
const OUTCOME_ICON = { ok: "i-check", warning: "i-alert", missing: "i-help", skipped: "i-minus" };
const STEP_ICON = { check_licence: "i-licence", check_cost: "i-cost", check_route: "i-route", check_wording: "i-words" };

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: not remembered */ } },
};
let lang = store.get("jp-lang") === "en" ? "en" : "bn";
let mode = "text";
let photo = null;
let samples = [];
let py = null;
let enginePromise = null;
let last = null; // { result, origin }
const $ = (id) => document.getElementById(id);
const t = () => T[lang];
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
const digits = (s) => (lang === "bn" ? String(s).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[d]) : String(s));
const money = (n) => {
  const s = Math.round(Number(n)).toString();
  const last3 = s.slice(-3), rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3; // lakh grouping, as in Bangladesh
  return lang === "bn" ? `${digits(grouped)} টাকা` : `Tk ${grouped}`;
};
const num = (n, d = 1) => digits(Number(n).toFixed(d).replace(/\.0+$/, ""));
const date = (iso) => {
  try { return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); }
  catch { return digits(iso); }
};
const cap = (s) => (lang === "en" && s ? s[0].toUpperCase() + s.slice(1) : s);
const loc = (v) => (v && typeof v === "object" ? v[lang] ?? v.en ?? "" : v ?? "");

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
function icon(id, cls = "ic") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", `#${id}`); s.append(u);
  return s;
}

// ---------------------------------------------------------------- language + theme
function applyLang() {
  document.documentElement.lang = lang;
  document.title = lang === "bn" ? "যাচাইপথ · অফার যাচাই" : "JachaiPath · Check a job offer";
  document.querySelectorAll("[data-t]").forEach((n) => { const v = t()[n.dataset.t]; if (typeof v === "string") n.textContent = v; });
  document.querySelectorAll("[data-t-placeholder]").forEach((n) => (n.placeholder = t()[n.dataset.tPlaceholder]));
  document.querySelectorAll("[data-t-aria]").forEach((n) => n.setAttribute("aria-label", t()[n.dataset.tAria]));
  const toggle = $("lang-toggle");
  toggle.lastElementChild.textContent = lang === "bn" ? "English" : "বাংলা";
  toggle.setAttribute("lang", lang === "bn" ? "en" : "bn");
  document.querySelectorAll(".how-n").forEach((n, i) => (n.textContent = digits(i + 1)));
  setTheme(currentTheme(), false);
  renderSamples();
  setEngineState($("engine").dataset.state);
  if (last) render(last.result, last.origin, false);
}
function currentTheme() {
  const set = document.documentElement.dataset.theme;
  if (set) return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function setTheme(theme, remember = true) {
  document.documentElement.dataset.theme = theme;
  if (remember) store.set("jp-theme", theme);
  const b = $("theme-toggle");
  b.replaceChildren(icon(theme === "dark" ? "i-sun" : "i-moon"));
  b.setAttribute("aria-label", theme === "dark" ? t().themeLight : t().themeDark);
}

// ---------------------------------------------------------------- engine
function setStatus(msg, error = false) {
  const s = $("status");
  s.textContent = msg || "";
  s.classList.toggle("error", !!error);
}
function setEngineState(state) {
  const e = $("engine");
  e.dataset.state = state;
  e.lastElementChild.textContent = t()[{ loading: "engineLoading", ready: "engineReady", failed: "engineFailed" }[state] || "engineLoading"];
}
function engine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const { loadPyodide } = await import(PYODIDE);
      const p = await loadPyodide();
      const manifest = await (await fetch("files.json")).json();
      for (const rel of manifest.py) {
        const path = "/jp/" + rel.slice(3);
        p.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
        p.FS.writeFile(path, await (await fetch(rel)).text());
      }
      p.runPython("import sys; sys.path.insert(0, '/jp')\nfrom app.browser import check_json, snapshot\nsnapshot()");
      py = p;
      setEngineState("ready");
      return p;
    })().catch((err) => { enginePromise = null; setEngineState("failed"); throw err; });
  }
  return enginePromise;
}

async function readPhoto(file) {
  const { default: Tesseract } = await import(TESSERACT);
  const worker = await Tesseract.createWorker("ben+eng");
  try {
    const { data } = await worker.recognize(file);
    return { text: data.text || "", quality: Math.max(0, Math.min(1, (data.confidence || 0) / 100)) };
  } finally {
    await worker.terminate();
  }
}

async function run(input) {
  const go = $("go");
  if (go.getAttribute("aria-busy") === "true") return;
  if (!input) {
    if (mode === "text") {
      const text = $("offer").value.trim();
      if (!text) { setStatus(t().needText, true); $("offer").focus(); return; }
      input = { text, source: "text", origin: { kind: "text" } };
    } else {
      if (!photo) { setStatus(t().needPhoto, true); return; }
      input = { photo, source: "tesseract.js ben+eng", origin: { kind: "photo" } };
    }
  }
  go.setAttribute("aria-busy", "true");
  go.disabled = true;
  try {
    if (!py) setStatus(t().loading);
    const p = await engine();
    let text = input.text || "", quality = 1;
    if (input.photo) { setStatus(t().reading); ({ text, quality } = await readPhoto(input.photo)); }
    setStatus(t().checking);
    p.globals.set("_args", p.toPy([text, quality, input.source, !!input.blurry]));
    const result = JSON.parse(p.runPython("check_json(*_args)"));
    render(result, input.origin, true);
    setStatus(t().done);
  } catch (err) {
    console.error(err);
    setStatus(t().failed, true);
  } finally {
    go.removeAttribute("aria-busy");
    go.disabled = false;
  }
}

// ---------------------------------------------------------------- input UI
function selectTab(name, focus = false) {
  mode = name;
  for (const n of ["text", "photo"]) {
    const tab = $(`tab-${n}`);
    tab.setAttribute("aria-selected", String(n === name));
    tab.tabIndex = n === name ? 0 : -1;
    $(`panel-${n}`).hidden = n !== name;
  }
  if (focus) $(`tab-${name}`).focus();
  setStatus("");
}
function setPhoto(file) {
  if (file && !file.type.startsWith("image/")) { setStatus(t().notImage, true); return; }
  photo = file || null;
  const img = $("preview");
  if (img.src) URL.revokeObjectURL(img.src);
  if (photo) { img.src = URL.createObjectURL(photo); img.alt = photo.name || ""; }
  $("preview-wrap").hidden = !photo;
  $("drop").hidden = !!photo;
  setStatus("");
}

function renderSamples() {
  const list = $("samples");
  list.replaceChildren(...samples.map((s, i) => {
    const meta = SAMPLE_META[s.id] || { channel: "", title: { bn: s.id, en: s.id }, alt: { bn: "", en: "" } };
    const b = el("button", { type: "button", class: "sample", "data-sample": s.id },
      el("img", { src: s.image, alt: loc(meta.alt), width: "720", height: "900", loading: i < 2 ? "eager" : "lazy", decoding: "async" }),
      el("span", { class: "sample-body" },
        el("span", { class: "sample-kind" }, t().channel[meta.channel] || ""),
        el("span", { class: "sample-title" }, loc(meta.title)),
        el("span", { class: "sample-go" }, t().trySample, icon("i-arrow", "ic sm"))));
    b.addEventListener("click", () => run({
      text: s.quality === "blurry" ? "" : s.text, blurry: s.quality === "blurry", source: "sample",
      origin: { kind: "sample", title: meta.title },
    }));
    return el("li", {}, b);
  }));
}

// ---------------------------------------------------------------- result
function chip(cls, iconId, text) { return el("span", { class: `chip ${cls}` }, iconId ? icon(iconId) : null, text); }
function outcomeChip(outcome) { return chip(outcome, OUTCOME_ICON[outcome], t().status[outcome] || outcome); }

function sourceLine(src) {
  if (!src) return null;
  return el("div", { class: "src" },
    el("p", {}, `${t().source}: ${loc(src.name)}`),
    el("p", { class: "src-meta" },
      src.sourceDate ? el("span", {}, `${t().dataDate}: ${date(src.sourceDate)}`) : null,
      src.demo ? chip("", "i-flask", t().demoTag) : null,
      src.verified ? null : chip("unv", "i-help", t().unverified)));
}
function sourcesBlock(list) {
  // Several rule rows can share one source; show each source once.
  const seen = new Set();
  const key = (s) => [loc(s.name), s.sourceDate, s.verified, s.demo].join("|");
  const uniq = (list || []).filter((s) => s && !seen.has(key(s)) && seen.add(key(s)));
  return uniq.length ? el("div", { class: "sources" }, uniq.map(sourceLine)) : null;
}

function fieldValue(key, f) {
  const v = f.value;
  if (f.display && f.display[lang]) return f.display[lang];
  if (key === "fee_bdt") return money(v);
  if (key === "salary" && v && typeof v === "object") return `${v.currency || ""} ${digits(Number(v.amount).toLocaleString("en-US"))}`.trim();
  if (key === "licence_number") return el("span", { class: "mono" }, String(v));
  return typeof v === "object" ? JSON.stringify(v) : digits(v);
}

function readTable(r) {
  const ex = r.extracted || {};
  const rows = FIELD_ORDER.map((k) => {
    const f = ex[k];
    const has = f && f.value !== null && f.value !== undefined && f.value !== "";
    const clear = has && f.confidence >= 0.6;
    return el("tr", {}, el("th", { scope: "row" }, t().fields[k]),
      el("td", {}, has ? [fieldValue(k, f), el("span", { class: `clarity ${clear ? "clear" : "unclear"}` }, `(${clear ? t().clear : t().unclear})`)]
        : el("span", { class: "none" }, t().notFound)));
  });
  return el("div", { class: "card read" }, el("table", {}, el("tbody", {}, rows)));
}

function evLicence(card) {
  const m = card.match;
  if (m) {
    return [el("dl", { class: "kv" },
      el("dt", {}, t().licence.inList), el("dd", {}, loc(m.name)),
      el("dt", {}, t().licence.number), el("dd", { class: "mono" }, m.licenceNumber),
      el("dt", {}, t().licence.status), el("dd", {}, cap(loc(m.statusLabel) || m.status)),
      m.district ? [el("dt", {}, t().licence.district), el("dd", {}, loc(m.district))] : null),
    el("p", { class: "muted" }, card.method === "licence_number" ? t().licence.byNumber : t().licence.byName)];
  }
  return el("p", {}, card.foundLicence ? [el("span", { class: "mono" }, card.foundLicence), " · ", t().licence.notInList] : t().licence.none);
}
function bar(label, value, max, cls = "") {
  const pct = max > 0 ? Math.max(3, Math.min(100, (value / max) * 100)) : 0;
  return el("div", {}, el("div", { class: "bar-label" }, el("span", {}, label), el("b", {}, money(value))),
    el("div", { class: `bar ${cls}`, role: "presentation" }, el("span", { style: `width:${pct}%` })));
}
function evCost(card) {
  if (!card.feeBdt) return el("p", {}, t().cost.noFee);
  const out = [];
  if (card.ceilingBdt) {
    const max = Math.max(card.feeBdt, card.ceilingBdt);
    const over = card.overchargeBdt > 0;
    out.push(el("div", { class: "bars" }, bar(t().cost.asked, card.feeBdt, max, over ? "over" : ""), bar(`${t().cost.limit}${card.countryName ? ` (${loc(card.countryName)})` : ""}`, card.ceilingBdt, max, "limit")));
    out.push(el("p", {}, el("strong", {}, over ? fill(t().cost.over, { amount: money(card.overchargeBdt), multiple: num(card.multiple) }) : t().cost.within)));
  } else {
    out.push(el("dl", { class: "kv" }, el("dt", {}, t().cost.asked), el("dd", {}, money(card.feeBdt))), el("p", { class: "muted" }, t().cost.noLimit));
  }
  if (card.monthsToRecoverFee) {
    out.push(el("dl", { class: "kv" }, el("dt", {}, t().cost.wagesThis), el("dd", {}, fill(t().cost.months, { n: num(card.monthsToRecoverFee) })),
      card.monthsToRecoverCeiling ? [el("dt", {}, t().cost.wagesLegal), el("dd", {}, fill(t().cost.months, { n: num(card.monthsToRecoverCeiling) }))] : null));
  }
  return out;
}
function evRoute(card) {
  const hits = card.hits || [];
  if (!hits.length) return el("p", {}, fill(t().route.none, { n: digits(card.rulesChecked ?? 0) }));
  return el("ul", { class: "items" }, hits.map((h) => el("li", { class: "item sig" }, el("strong", {}, loc(h.title)),
    h.matched && h.matched.length ? el("span", { class: "muted" }, fill(t().route.matched, { words: h.matched.join(", ") })) : null)));
}
function evWording(card) {
  const phrases = card.phrases || [];
  return [el("p", {}, el("strong", {}, t().wording[card.band] || "")),
    el("p", { class: "muted" }, fill(t().wording.score, { score: digits(card.score ?? 0), high: digits(card.thresholds?.high ?? "") })),
    phrases.length ? el("div", { class: "phrases" }, phrases.slice(0, 8).map((p) => chip("warning", null, typeof p === "string" ? p : loc(p.text || p.phrase || p.label || p)))) : null];
}

function evidenceCards(r) {
  const make = { check_licence: [t().licence.title, evLicence], check_cost: [t().cost.title, evCost],
    check_route: [t().route.title, evRoute], check_wording: [t().wording.title, evWording] };
  return (r.steps || []).filter((s) => make[s.step]).map((s) => {
    const [title, body] = make[s.step];
    return el("article", { class: "card ev" },
      el("div", { class: "ev-head" }, el("span", { class: "ev-ic" }, icon(STEP_ICON[s.step])), el("h4", {}, title), outcomeChip(s.outcome)),
      body(s.card || {}), sourcesBlock(s.sources));
  });
}

function render(r, origin, announce) {
  last = { result: r, origin };
  const box = $("result");
  const state = r.verdict.state;
  const [label, summary] = t().verdict[state] || t().verdict.could_not_verify;
  const fromText = origin.kind === "sample" ? `${t().from.sample}: ${loc(origin.title)}` : t().from[origin.kind];
  const demo = (r.sources || []).some((s) => s.demo);
  const blocks = [
    el("div", { class: "result-head" }, el("h2", { id: "result-title" }, t().heading), el("span", { class: "muted sm" }, fromText)),
    el("div", { class: `verdict v-${state}` },
      el("span", { class: "verdict-ic" }, icon(VERDICT_ICON[state] || "i-help")),
      el("p", { class: "label" }, label), el("p", { class: "summary" }, summary),
      demo ? el("div", { class: "verdict-meta" }, chip("", "i-flask", t().demoTag)) : null),
  ];
  if (r.signals.length) blocks.push(el("section", {}, el("h3", { class: "block-title" }, t().found),
    el("ul", { class: "items" }, r.signals.map((s) => el("li", { class: "item sig" }, el("strong", {}, loc(s.title)), el("span", {}, loc(s.reason)), sourceLine(s.source))))));
  if (r.missing.length) blocks.push(el("section", {}, el("h3", { class: "block-title" }, t().missing),
    el("ul", { class: "items" }, r.missing.map((m) => el("li", { class: "item miss" }, el("strong", {}, loc(m.title)),
      m.action ? el("span", { class: "todo" }, el("b", {}, t().whatToDo), " ", loc(m.action)) : null)))));
  if (r.notes.length) blocks.push(el("section", {}, el("h3", { class: "block-title" }, t().notes),
    el("ul", { class: "items" }, r.notes.map((n) => el("li", { class: "item" }, el("strong", {}, loc(n.title)), n.reason ? el("span", {}, loc(n.reason)) : null)))));
  blocks.push(el("section", {}, el("h3", { class: "block-title" }, t().read), readTable(r)));
  const ev = evidenceCards(r);
  if (ev.length) blocks.push(el("section", {}, el("h3", { class: "block-title" }, t().evidence), el("div", { class: "evidence" }, ev)));
  if (r.input && r.input.text) {
    const red = r.steps?.find((s) => s.step === "read_image")?.card?.redactions;
    blocks.push(el("details", { class: "card record" }, el("summary", {}, t().record, icon("i-arrow")),
      el("div", { class: "record-body" },
        red ? el("p", { class: "muted sm" }, fill(t().redactions, { phones: digits(red.phones ?? 0), ids: digits(red.ids ?? 0), passports: digits(red.passports ?? 0) })) : null,
        el("pre", { class: "read-text" }, r.input.text))));
  }
  const again = el("button", { type: "button", class: "btn outline" }, icon("i-plus"), t().newCheck);
  again.addEventListener("click", () => {
    $("offer").value = ""; setPhoto(null); selectTab("text"); setStatus("");
    $("check").scrollIntoView({ block: "start" }); $("offer").focus({ preventScroll: true });
  });
  blocks.push(el("section", { class: "card next" }, el("h3", {}, t().nextTitle), el("p", {}, t().nextBody), again));
  box.replaceChildren(...blocks);
  box.hidden = false;
  if (announce) { box.scrollIntoView({ block: "start" }); box.focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- start
async function init() {
  $("lang-toggle").addEventListener("click", () => { lang = lang === "bn" ? "en" : "bn"; store.set("jp-lang", lang); applyLang(); });
  $("theme-toggle").addEventListener("click", () => setTheme(currentTheme() === "dark" ? "light" : "dark"));
  for (const n of ["text", "photo"]) $(`tab-${n}`).addEventListener("click", () => selectTab(n));
  document.querySelector(".segmented").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    selectTab(mode === "text" ? "photo" : "text", true);
  });
  $("photo").addEventListener("change", (e) => setPhoto(e.target.files[0]));
  $("photo-change").addEventListener("click", () => { setPhoto(null); $("photo").value = ""; $("photo").click(); });
  const drop = $("drop");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); setPhoto(e.dataTransfer.files[0]); });
  $("go").addEventListener("click", () => run());
  $("hero-cta").addEventListener("click", () => setTimeout(() => $(mode === "text" ? "offer" : "photo").focus({ preventScroll: true }), 300));
  applyLang();
  try {
    ({ samples } = await (await fetch("files.json")).json());
    renderSamples();
  } catch { /* samples are optional; the rest of the page works without them */ }
  engine().catch(() => {}); // warm up in the background; a failure shows in the engine line
}

init();
