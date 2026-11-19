// JachaiPath static demo: the server's rules (Python) run in the browser with Pyodide;
// photos are read in the browser with tesseract.js. Nothing is uploaded.
// Text from an offer is untrusted: it is only ever inserted with textContent.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.mjs";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js";

const T = {
  bn: {
    demo: "ডেমো: এজেন্সি ও লাইসেন্স নম্বরগুলো কাল্পনিক। যাচাই আপনার ফোন বা কম্পিউটারেই চলে; লেখা বা ছবি কোথাও পাঠানো হয় না।",
    title: "চাকরির অফার যাচাই করুন",
    lead: "টাকা দেওয়ার আগে বিদেশের চাকরির অফারটি যাচাই করুন। এজেন্সির লাইসেন্স, খরচের সরকারি সীমা, যাওয়ার পথ আর চাপ দেওয়ার ভাষা দেখা হয়।",
    inputTitle: "অফার দিন", tabText: "লেখা পেস্ট করুন", tabPhoto: "ছবি", tabSamples: "নমুনা",
    placeholder: "অফারের লেখা এখানে পেস্ট করুন",
    photoHint: "অফারের একটি পরিষ্কার ছবি বেছে নিন। ছবিটি এখানেই পড়া হয়, কোথাও পাঠানো হয় না।",
    choosePhoto: "ছবি বেছে নিন",
    samplesHint: "চারটি কাল্পনিক নমুনা অফার। একটি বেছে নিয়ে যাচাই করুন।",
    check: "যাচাই করুন",
    needInput: "অফারের লেখা দিন, একটি ছবি বা একটি নমুনা বেছে নিন।",
    loading: "যাচাইয়ের নিয়মগুলো লোড হচ্ছে। প্রথমবার একটু সময় লাগে…",
    reading: "ছবির লেখা পড়া হচ্ছে…", checking: "যাচাই করা হচ্ছে…", done: "যাচাই শেষ।",
    failed: "কিছু একটা ভুল হয়েছে। পেজটি আবার লোড করে চেষ্টা করুন।",
    verdict: {
      verified: ["তথ্য মিলেছে", "আমরা যা যা যাচাই করেছি, সব মিলেছে।"],
      could_not_verify: ["যাচাই করা যায়নি", "কিছু তথ্য পড়া বা মেলানো যায়নি। নিচে দেখুন কী বাকি আছে।"],
      high_risk: ["উচ্চ ঝুঁকির লক্ষণ", "এই অফারে ঝুঁকির লক্ষণ পাওয়া গেছে। টাকা দেওয়ার আগে নিচের তথ্য দেখুন।"],
    },
    why: "কেন", missing: "যা পাওয়া যায়নি", notes: "অন্যান্য তথ্য", todo: "কী করবেন: ",
    source: "উৎস: ", unverified: "উৎস এখনো যাচাই হয়নি", demoTag: "ডেমো",
    readTitle: "যা পড়া হয়েছে", textTitle: "পড়া লেখা (ফোন, আইডি ও পাসপোর্ট নম্বর লুকানো)",
    fields: { agency_name: "এজেন্সির নাম", licence_number: "লাইসেন্স নম্বর", country: "দেশ", job: "কাজ",
      fee_bdt: "মোট খরচ", salary: "বেতন", visa_type: "ভিসা", contact_channel: "যোগাযোগ", contact_phone: "ফোন (লুকানো)" },
    taka: "টাকা",
    aboutTitle: "কীভাবে কাজ করে",
    about1: "ফলাফল মাত্র তিনটি: তথ্য মিলেছে, যাচাই করা যায়নি, অথবা উচ্চ ঝুঁকির লক্ষণ। কোনো এজেন্সিকে আমরা দোষী বলি না।",
    about2: "প্রতিটি সিদ্ধান্ত লেখা নিয়ম থেকে আসে, আর প্রতিটি কারণের সাথে উৎস ও তারিখ দেখানো হয়। কিছু পরিষ্কার না হলে আমরা অনুমান করি না; ফলাফল হয় \"যাচাই করা যায়নি\"।",
    about3: "এটি হালকা ডেমো: পুরো অ্যাপে ভাষা-মডেল, ভয়েস ও কর্মকর্তাদের অংশ আছে। কোনো সিদ্ধান্তের আগে সরকারি উৎসে নিজে যাচাই করুন। হটলাইন ১৬১৩৫ (উৎস এখনো যাচাই হয়নি)।",
    foot: "JachaiPath হ্যাকাথন প্রকল্প। ডেমো ডেটা কাল্পনিক। ব্রাউজারে চলে Pyodide ও tesseract.js দিয়ে।",
  },
  en: {
    demo: "Demo: agencies and licence numbers are fictional. The check runs on your phone or computer; no text or photo is sent anywhere.",
    title: "Check a job offer",
    lead: "Check an overseas job offer before you pay. We look at the agency's licence, the legal cost limit, the route and pressure wording.",
    inputTitle: "Your offer", tabText: "Paste text", tabPhoto: "Photo", tabSamples: "Samples",
    placeholder: "Paste the offer text here",
    photoHint: "Choose a clear photo of the offer. It is read here and not sent anywhere.",
    choosePhoto: "Choose a photo",
    samplesHint: "Four fictional sample offers. Pick one and check it.",
    check: "Check",
    needInput: "Paste the offer text, or choose a photo or a sample.",
    loading: "Loading the checking rules. This takes a moment the first time…",
    reading: "Reading the text in the photo…", checking: "Checking…", done: "Check finished.",
    failed: "Something went wrong. Reload the page and try again.",
    verdict: {
      verified: ["Verified", "Everything we checked matched."],
      could_not_verify: ["Could not verify", "Some details couldn't be read or matched. See what's missing below."],
      high_risk: ["High-risk signals", "We found warning signs in this offer. Read the details below before you pay any money."],
    },
    why: "Why", missing: "What's missing", notes: "Other information", todo: "What to do: ",
    source: "Source: ", unverified: "Source not yet verified", demoTag: "Demo",
    readTitle: "What was read", textTitle: "Text read (phone, ID and passport numbers hidden)",
    fields: { agency_name: "Agency", licence_number: "Licence number", country: "Country", job: "Job",
      fee_bdt: "Total cost", salary: "Salary", visa_type: "Visa", contact_channel: "Contact", contact_phone: "Phone (hidden)" },
    taka: "Tk",
    aboutTitle: "How it works",
    about1: "There are only three results: Verified, Could not verify, or High-risk signals. We never call an agency guilty of anything.",
    about2: "Every decision comes from a written rule, and every reason shows its source and date. When something is unclear we don't guess: the result is \"Could not verify\".",
    about3: "This is a light demo: the full app adds a language model, voice and a staff area. Before deciding anything, check the official source yourself. Hotline 16135 (source not yet verified).",
    foot: "JachaiPath hackathon project. Demo data is fictional. Runs in your browser with Pyodide and tesseract.js.",
  },
};

let lang = "bn";
let mode = "text";
let sample = null;
let photo = null;
let py = null;
let lastResult = null;
const $ = (id) => document.getElementById(id);
const t = () => T[lang];
const digits = (s) => (lang === "bn" ? String(s).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[d]) : String(s));
const money = (n) => {
  const s = Math.round(Number(n)).toString();
  const last3 = s.slice(-3), rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3; // lakh grouping
  return lang === "bn" ? `${digits(grouped)} টাকা` : `Tk ${grouped}`;
};

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (v !== undefined && v !== null) n.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined) n.append(c instanceof Node ? c : String(c));
  return n;
}

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach((n) => (n.textContent = t()[n.dataset.t]));
  document.querySelectorAll("[data-t-placeholder]").forEach((n) => (n.placeholder = t()[n.dataset.tPlaceholder]));
  document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  if (lastResult) render(lastResult);
}

function setStatus(msg) { $("status").textContent = msg || ""; }

async function engine() {
  if (py) return py;
  setStatus(t().loading);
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
  return py;
}

async function readPhoto(file) {
  setStatus(t().reading);
  const { default: Tesseract } = await import(TESSERACT);
  const worker = await Tesseract.createWorker("ben+eng");
  try {
    const { data } = await worker.recognize(file);
    return { text: data.text || "", quality: Math.max(0, Math.min(1, (data.confidence || 0) / 100)) };
  } finally {
    await worker.terminate();
  }
}

async function run() {
  const go = $("go");
  let text = "", quality = 1, source = "text", blurry = false;
  if (mode === "text") text = $("offer").value.trim();
  if (mode === "samples" && sample) { text = sample.quality === "blurry" ? "" : sample.text; blurry = sample.quality === "blurry"; source = "sample"; }
  if (mode === "photo" && !photo) text = "";
  if (!text && !blurry && !(mode === "photo" && photo)) { setStatus(t().needInput); return; }
  go.disabled = true;
  try {
    const p = await engine();
    if (mode === "photo") { const r = await readPhoto(photo); text = r.text; quality = r.quality; source = "tesseract.js ben+eng"; }
    setStatus(t().checking);
    p.globals.set("_args", p.toPy([text, quality, source, blurry]));
    lastResult = JSON.parse(p.runPython("check_json(*_args)"));
    render(lastResult);
    setStatus(t().done);
    $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    console.error(err);
    setStatus(t().failed);
  } finally {
    go.disabled = false;
  }
}

function sourceLine(src) {
  if (!src) return null;
  const name = (src.name && src.name[lang]) || "";
  return el("div", { class: "src" }, t().source, name, src.sourceDate ? ` · ${digits(src.sourceDate)}` : "",
    src.demo ? el("span", { class: "tag" }, t().demoTag) : null,
    src.verified ? null : el("span", { class: "tag unv" }, t().unverified));
}

function fieldValue(key, f) {
  const v = f.value;
  if (f.display && f.display[lang]) return f.display[lang];
  if (key === "fee_bdt") return money(v);
  if (key === "salary" && v && typeof v === "object") return `${digits(v.amount)} ${v.currency || ""}`.trim();
  if (key === "contact_phone" && v && typeof v === "object") return (v.masked || []).join(", ");
  return typeof v === "object" ? JSON.stringify(v) : digits(v);
}

function render(r) {
  const box = $("result");
  box.replaceChildren();
  const state = r.verdict.state;
  const [label, summary] = t().verdict[state] || t().verdict.could_not_verify;
  box.append(el("div", { class: `verdict v-${state}` }, el("p", { class: "label" }, label), el("p", {}, summary)));
  if (r.signals.length) {
    box.append(el("h3", {}, t().why), el("ul", { class: "items" }, r.signals.map((s) =>
      el("li", { class: "item sig" }, el("strong", {}, s.title[lang]), s.reason[lang], sourceLine(s.source)))));
  }
  if (r.missing.length) {
    box.append(el("h3", {}, t().missing), el("ul", { class: "items" }, r.missing.map((m) =>
      el("li", { class: "item miss" }, el("strong", {}, m.title[lang]), m.action ? [t().todo, m.action[lang]] : null))));
  }
  if (r.notes.length) {
    box.append(el("h3", {}, t().notes), el("ul", { class: "items" }, r.notes.map((n) =>
      el("li", { class: "item note" }, el("strong", {}, n.title[lang]), n.reason ? n.reason[lang] : null))));
  }
  const rows = Object.entries(r.extracted || {}).filter(([, f]) => f && f.value !== null && f.confidence >= 0.6);
  const det = el("details", {}, el("summary", {}, t().readTitle));
  if (rows.length) {
    det.append(el("table", {}, el("tbody", {}, rows.map(([k, f]) => el("tr", {}, el("th", {}, t().fields[k] || k), el("td", {}, fieldValue(k, f)))))));
  }
  if (r.input && r.input.text) det.append(el("h3", {}, t().textTitle), el("pre", {}, r.input.text));
  box.append(det);
  box.hidden = false;
}

function selectTab(name) {
  mode = name;
  for (const n of ["text", "photo", "samples"]) {
    $(`tab-${n}`).setAttribute("aria-selected", String(n === name));
    $(`panel-${n}`).hidden = n !== name;
  }
}

async function init() {
  document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => { lang = b.dataset.lang; applyLang(); }));
  for (const n of ["text", "photo", "samples"]) $(`tab-${n}`).addEventListener("click", () => selectTab(n));
  $("photo").addEventListener("change", (e) => {
    photo = e.target.files[0] || null;
    const img = $("preview");
    if (photo) { img.src = URL.createObjectURL(photo); img.hidden = false; } else { img.hidden = true; }
  });
  $("go").addEventListener("click", run);
  const { samples } = await (await fetch("files.json")).json();
  $("samples").replaceChildren(...samples.map((s) => {
    const b = el("button", { type: "button", class: "sample", "aria-pressed": "false" }, el("img", { src: s.image, alt: "" }), s.id.replace("sample-", ""));
    b.addEventListener("click", () => {
      sample = s;
      document.querySelectorAll(".sample").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    });
    return b;
  }));
  applyLang();
  engine().then(() => setStatus("")).catch(() => setStatus(t().failed)); // warm up in the background
}

init();
