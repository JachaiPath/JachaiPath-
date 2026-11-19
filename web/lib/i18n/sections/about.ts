import type { Widen } from "../types"

const bn = {
  title: "যাচাইপথ কীভাবে কাজ করে",
  lead: "কীভাবে সিদ্ধান্ত হয়, কী তথ্য রাখা হয়, এই সেবার সীমা কী, আর ফলাফল ভুল মনে হলে কী করবেন।",
  toc: "এই পাতায়",
  how: {
    title: "কীভাবে সিদ্ধান্ত হয়",
    steps: [
      "ছবি বা লেখা থেকে অক্ষর পড়া হয় (ওসিআর)।",
      "কম্পিউটার লেখা থেকে শুধু তথ্য খুঁজে বের করে: এজেন্সির নাম, লাইসেন্স নম্বর, দেশ, কাজ, বেতন, খরচ।",
      "নির্দিষ্ট নিয়ম সেই তথ্য লাইসেন্স তালিকা, সরকারি খরচের সীমা, যাত্রাপথের নিয়ম ও চাপের ভাষার তালিকার সাথে মেলায়।",
      "একটি সিদ্ধান্ত-তালিকা তিনটি ফলাফলের একটি দেয়। প্রতিটি কারণ, উৎস ও নিয়মের সংস্করণ প্রমাণ রেকর্ডে থাকে।",
    ],
    aiNote: "কৃত্রিম বুদ্ধিমত্তা কখনো ফলাফল ঠিক করে না। ফলাফল আসে লিখিত নিয়ম থেকে, যা যে কেউ পরীক্ষা করতে পারেন।",
    statesTitle: "তিনটি ফলাফল",
    states: {
      verified: "যা যা যাচাই করা হয়েছে, সব যাচাই করা উৎসের সাথে মিলেছে। তবু চুক্তিপত্র ভালো করে পড়ুন।",
      could_not_verify: "কিছু পড়া বা মেলানো যায়নি। আমরা অনুমান করি না; কী বাকি আছে তা দেখাই।",
      high_risk: "অন্তত একটি ঝুঁকির লক্ষণ পাওয়া গেছে। টাকা দেওয়ার আগে ভেবে দেখুন।",
    },
    neverAccuse: "ফলাফল কাউকে দোষী বলে না। এটি শুধু অফারে পাওয়া লক্ষণ দেখায়।",
  },
  data: {
    title: "কী তথ্য রাখা হয়",
    keepTitle: "যা রাখা হয়",
    keep: [
      "ছবি থেকে পড়া লেখা, যেখানে ফোন, আইডি ও পাসপোর্ট নম্বর ঢেকে দেওয়া হয়",
      "কোন নিয়ম ও কোন উৎসে ফলাফল এসেছে",
      "যাচাইয়ের সময়",
    ],
    dropTitle: "যা রাখা হয় না",
    drop: [
      "আপনার নাম, ফোন, আইডি বা পাসপোর্ট নম্বর",
      "আপনার ছবি (যদি না আপনি রাখতে বলেন)",
      "আপনার অবস্থান বা কোনো অ্যাকাউন্ট",
    ],
    delete: "ফলাফল পাতায় \"আমার তথ্য মুছে দিন\" চাপলে ফলাফল, প্রমাণ ও আপিল সব মুছে যায়।",
    officers: "কর্মকর্তারা শুধু মোট হিসাব ও ঢাকা-নম্বরের প্রমাণ দেখেন। কোনো কর্মীর পরিচয় তাদের কাছে যায় না।",
  },
  limits: {
    title: "এই সেবার সীমা",
    items: [
      "এখন যা দেখছেন তা ডেমো ডেটা। এজেন্সিগুলো কাল্পনিক।",
      "সরকারি খরচের সীমা ও হেল্পলাইনের মতো তথ্য মূল উৎসের সাথে মেলানো না হওয়া পর্যন্ত \"যাচাই হয়নি\" দেখায়।",
      "ঝাপসা ছবি বা হাতের লেখা ভুল পড়া হতে পারে।",
      "আমরা শুধু জানা লক্ষণ খুঁজি। নতুন ধরনের কৌশল ধরা নাও পড়তে পারে।",
      "এটি আইনি পরামর্শ নয়, সরকারি সেবাও নয়।",
    ],
  },
  appeal: {
    title: "ফলাফল ভুল মনে হলে",
    steps: [
      "ফলাফল পাতায় \"ফলাফল ভুল মনে হচ্ছে?\" চাপুন।",
      "কী ভুল হয়েছে বেছে নিন। চাইলে কিছু লিখুন, কিন্তু নিজের নাম বা নম্বর লিখবেন না।",
      "একটি আপিল কোড পাবেন। কোডটি লিখে রাখুন।",
      "একজন কর্মকর্তা প্রমাণ দেখে সিদ্ধান্ত দেবেন। কোড দিয়ে অবস্থা দেখতে পারবেন।",
    ],
  },
  sources: {
    title: "উৎস ও যাচাইয়ের অবস্থা",
    lead: "প্রতিটি নিয়মের সারিতে উৎস, তারিখ ও \"যাচাই হয়েছে কি না\" লেখা থাকে। যাচাই না হলে ফলাফলেও তা দেখায়।",
    items: [
      ["লাইসেন্স তালিকা", "ডেমো: কাল্পনিক এজেন্সি। আসল তালিকা যুক্ত হবে যাচাইয়ের পরে।"],
      ["সরকারি খরচের সীমা", "শুধু সৌদি আরব (১,৬৫,০০০ টাকা), মূল সার্কুলারের সাথে যাচাই বাকি।"],
      ["বিনিময় হার", "আনুমানিক, যাচাই বাকি।"],
      ["যাত্রাপথের নিয়ম", "দলের লেখা, সরকারি সতর্কবার্তার সাথে যাচাই বাকি।"],
      ["চাপের ভাষার তালিকা", "দলের লেখা; লেবেল করা বিজ্ঞাপন দিয়ে পরে উন্নত হবে।"],
      ["অভিযোগের হেল্পলাইন", "১৬১৩৫, যাচাই বাকি।"],
    ],
  },
}

const en: Widen<typeof bn> = {
  title: "How JachaiPath works",
  lead: "How decisions are made, what data is kept, the limits of this tool, and what to do if a result looks wrong.",
  toc: "On this page",
  how: {
    title: "How decisions are made",
    steps: [
      "The text is read from the photo or document (OCR).",
      "The computer only finds facts in the text: agency name, licence number, country, job, salary and cost.",
      "Fixed rules compare those facts with the licence list, the legal cost limit, route rules and a list of pressure wording.",
      "A decision table gives one of three results. Every reason, source and rule version is kept in the evidence record.",
    ],
    aiNote: "AI never decides a result. Results come from written rules that anyone can inspect.",
    statesTitle: "The three results",
    states: {
      verified: "Everything we checked matched a verified source. Still read the contract carefully.",
      could_not_verify: "Something couldn't be read or matched. We never guess; we show what is missing.",
      high_risk: "At least one warning sign was found. Think carefully before paying any money.",
    },
    neverAccuse: "A result never accuses anyone. It only shows the signals found in the offer.",
  },
  data: {
    title: "What data is kept",
    keepTitle: "What is kept",
    keep: [
      "The text read from the photo, with phone, ID and passport numbers hidden",
      "Which rules and sources produced the result",
      "When the check was made",
    ],
    dropTitle: "What is not kept",
    drop: [
      "Your name, phone, ID or passport number",
      "Your photo (unless you ask us to keep it)",
      "Your location or any account",
    ],
    delete: "Pressing \"Delete my data\" on the result page deletes the result, its evidence and any appeal.",
    officers: "Officers only see totals and evidence with numbers hidden. No worker's identity reaches them.",
  },
  limits: {
    title: "Limits of this tool",
    items: [
      "What you see now is demo data. The agencies are fictional.",
      "Facts like the legal cost limit and the helpline show as \"not yet verified\" until checked against the original source.",
      "Blurry photos or handwriting may be misread.",
      "We only look for known signals. New tricks may not be caught.",
      "This is not legal advice and not a government service.",
    ],
  },
  appeal: {
    title: "If a result looks wrong",
    steps: [
      "On the result page, press \"Think this result is wrong?\".",
      "Choose what went wrong. You can add a note, but don't write your name or numbers.",
      "You'll get an appeal code. Write it down.",
      "An officer reviews the evidence and decides. Use the code to check the status.",
    ],
  },
  sources: {
    title: "Sources and verification status",
    lead: "Every rule row records its source, its date and whether it has been verified. If not, results say so.",
    items: [
      ["Licence list", "Demo: fictional agencies. The real list is added after it is verified."],
      ["Legal cost limit", "Saudi Arabia only (Tk 165,000), not yet verified against the original circular."],
      ["Exchange rates", "Approximate, not yet verified."],
      ["Route rules", "Written by the team, not yet checked against official advisories."],
      ["Pressure wording list", "Written by the team; to be improved with a labelled ad set."],
      ["Complaint helpline", "16135, not yet verified."],
    ],
  },
}

const section = { bn, en }
export default section
