/**
 * Bangla is the source dictionary. English must match its shape (see en.ts).
 * Copy rules: short sentences, everyday words, one idea per line.
 * Never use the banned words listed in scripts/check-copy.mjs.
 */
const bn = {
  meta: {
    title: "যাচাইপথ — বিদেশে চাকরির অফার যাচাই",
    description:
      "বিদেশে চাকরির বিজ্ঞাপন বা অফার লেটারের ছবি দিন। এজেন্সির লাইসেন্স, খরচ ও পথ যাচাই করে বাংলায় ফলাফল জানুন।",
  },
  common: {
    appName: "যাচাইপথ",
    tagline: "বিদেশে চাকরির অফার যাচাই",
    skipToContent: "মূল অংশে যান",
    demoData: "ডেমো ডেটা",
    demoDataLong: "এখানে দেখানো সব তথ্য ডেমো ডেটা, আসল রেকর্ড নয়।",
    back: "পেছনে যান",
    close: "বন্ধ করুন",
    learnMore: "আরও জানুন",
    home: "প্রথম পাতা",
  },
  nav: {
    label: "প্রধান মেনু",
    check: "যাচাই",
    coach: "প্রস্তুতি",
    passport: "দক্ষতা সনদ",
    about: "তথ্য ও সুরক্ষা",
  },
  lang: {
    change: "ভাষা বদলান",
    /** Shown on the Bangla page: the other language, in its own script. */
    other: "English",
  },
  theme: {
    toDark: "অন্ধকার থিম চালু করুন",
    toLight: "আলো থিম চালু করুন",
  },
  offline: {
    banner: "ইন্টারনেট সংযোগ নেই। আগে দেখা ফলাফল এখনো দেখতে পারবেন।",
    back: "আবার ইন্টারনেট সংযোগ পাওয়া গেছে।",
    pageTitle: "আপনি এখন অফলাইনে",
    pageBody:
      "নতুন যাচাই করতে ইন্টারনেট লাগবে। আগে দেখা ফলাফল এই ফোনে রাখা আছে।",
    retry: "আবার চেষ্টা করুন",
  },
  states: {
    loading: "লোড হচ্ছে…",
    errorTitle: "তথ্য আনা যায়নি",
    errorBody: "আবার চেষ্টা করুন। বারবার না হলে কিছুক্ষণ পরে আসুন।",
    retry: "আবার চেষ্টা করুন",
    offlineTitle: "আপনি অফলাইনে আছেন",
    offlineBody: "ইন্টারনেট চালু করে আবার চেষ্টা করুন।",
    emptyTitle: "এখনো কিছু নেই",
    emptyBody: "এখানে দেখানোর মতো কোনো তথ্য এখনো নেই।",
  },
  verdict: {
    verified: {
      label: "তথ্য মিলেছে",
      summary: "আমরা যা যা যাচাই করেছি, সব মিলেছে।",
    },
    could_not_verify: {
      label: "যাচাই করা যায়নি",
      summary: "কিছু তথ্য পড়া বা মেলানো যায়নি। নিচে দেখুন কী বাকি আছে।",
    },
    high_risk: {
      label: "উচ্চ ঝুঁকির লক্ষণ",
      summary:
        "এই অফারে ঝুঁকির লক্ষণ পাওয়া গেছে। টাকা দেওয়ার আগে নিচের তথ্য দেখুন।",
    },
  },
  source: {
    source: "উৎস",
    dataDate: "তথ্যের তারিখ",
    verified: "উৎস যাচাই করা হয়েছে",
    unverified: "উৎস এখনো যাচাই হয়নি",
    noLink: "লিংক যাচাই বাকি",
    rule: "নিয়ম",
    version: "সংস্করণ",
  },
  home: {
    promise: "টাকা দেওয়ার আগে চাকরির অফার যাচাই করুন",
    sub: "ছবি বা পিডিএফ দিন, অথবা অফারের লেখা কপি করে দিন। লাইসেন্স, খরচ ও যাত্রার শর্ত দেখে সিদ্ধান্ত নিন।",
    cta: "অফার যাচাই করুন",
    trustTitle: "আপনার নিরাপত্তা",
    trust: {
      free: {
        title: "সম্পূর্ণ বিনামূল্যে",
        body: "যাচাই করতে কোনো টাকা লাগে না, কখনো লাগবে না।",
      },
      identity: {
        title: "অ্যাকাউন্ট লাগে না",
        body: "লগইন ছাড়াই অফার যাচাই করুন। পাঠানোর আগে ব্যক্তিগত তথ্য ঢেকে দিন।",
      },
      photo: {
        title: "ছবি মুছে ফেলা হয়",
        body: "যাচাই শেষে ছবি মুছে যায়, যদি না আপনি রাখতে বলেন।",
      },
    },
    samplesTitle: "নমুনা অফার দিয়ে দেখুন",
    samplesBody: "এগুলো বানানো নমুনা। কোনো আসল এজেন্সি নয়।",
    trySample: "এটি যাচাই করুন",
    howDecides: "কীভাবে সিদ্ধান্ত নেওয়া হয়",
  },
  footer: {
    forOfficers: "কর্মকর্তাদের জন্য",
    designSystem: "ডিজাইন সিস্টেম",
    free: "যাচাইপথ সবসময় বিনামূল্যে।",
    notGovernment:
      "যাচাইপথ একটি হ্যাকাথন প্রকল্প। এটি সরকারি সেবা নয়।",
  },
  notFound: {
    title: "এই পাতাটি পাওয়া যায়নি",
    body: "লিংকটি ভুল হতে পারে, বা পাতাটি সরানো হয়েছে।",
    home: "প্রথম পাতায় যান",
  },
  channel: {
    social_post: "সামাজিক মাধ্যমের পোস্ট",
    offer_letter: "অফার লেটার",
    chat_message: "চ্যাট মেসেজ",
    visa_document: "ভিসা বা ওয়ার্ক পারমিটের ছবি",
  },
}

export default bn
