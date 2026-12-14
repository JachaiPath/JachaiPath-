import type { Dictionary } from "../types"

const en: Dictionary = {
  meta: {
    title: "JachaiPath — check overseas job offers",
    description:
      "Send a photo of an overseas job ad or offer letter. We check the agency's licence, the cost and the route, and explain the result in Bangla.",
  },
  common: {
    appName: "JachaiPath",
    tagline: "Check overseas job offers",
    skipToContent: "Skip to main content",
    demoData: "Demo data",
    demoDataLong: "Everything shown here is demo data, not real records.",
    back: "Go back",
    close: "Close",
    learnMore: "Learn more",
    home: "Home",
  },
  nav: {
    label: "Main menu",
    check: "Check",
    coach: "Test prep",
    passport: "Skill passport",
    about: "Safeguards",
  },
  lang: {
    change: "Change language",
    other: "বাংলা",
  },
  theme: {
    toDark: "Switch to dark theme",
    toLight: "Switch to light theme",
  },
  offline: {
    banner: "You're offline. Results you've already seen are still available.",
    back: "You're back online.",
    pageTitle: "You're offline",
    pageBody:
      "You need the internet to run a new check. Results you've already seen are saved on this phone.",
    retry: "Try again",
  },
  states: {
    loading: "Loading…",
    errorTitle: "Couldn't load this",
    errorBody: "Please try again. If it keeps failing, come back a little later.",
    retry: "Try again",
    offlineTitle: "You're offline",
    offlineBody: "Connect to the internet and try again.",
    emptyTitle: "Nothing here yet",
    emptyBody: "There's nothing to show here yet.",
  },
  verdict: {
    verified: {
      label: "Verified",
      summary: "Everything we checked matched.",
    },
    could_not_verify: {
      label: "Could not verify",
      summary:
        "Some details couldn't be read or matched. See what's missing below.",
    },
    high_risk: {
      label: "High-risk signals",
      summary:
        "We found warning signs in this offer. Read the details below before you pay any money.",
    },
  },
  source: {
    source: "Source",
    dataDate: "Data date",
    verified: "Source verified",
    unverified: "Source not yet verified",
    noLink: "Link pending verification",
    rule: "Rule",
    version: "version",
  },
  home: {
    promise: "Check a job offer before you pay anyone",
    sub: "Upload a photo or PDF, or paste the offer text. See what the licence, fee and travel terms tell you.",
    cta: "Check an offer",
    trustTitle: "Your safety",
    trust: {
      free: {
        title: "Always free",
        body: "Checking costs nothing, and it never will.",
      },
      identity: {
        title: "No account needed",
        body: "You can check an offer without signing in. Cover personal details before uploading.",
      },
      photo: {
        title: "Your photo is deleted",
        body: "The photo is deleted after the check, unless you ask us to keep it.",
      },
    },
    samplesTitle: "Try a sample offer",
    samplesBody: "These are made-up samples, not real agencies.",
    trySample: "Check this one",
    howDecides: "How decisions are made",
  },
  history: {
    title: "My checks",
    lead: "Checks made on this phone. Only the result, date and agency name are kept; no photos or text.",
    emptyTitle: "No checks yet",
    emptyBody: "When you check an offer, it shows up here.",
    agencyUnknown: "Agency name not found",
    open: "Open result",
    clear: "Clear the list",
    confirmTitle: "Clear the list?",
    confirmBody: "The list is removed from this phone. Results on the server are not deleted; use \"Delete my data\" on each result for that.",
    confirm: "Yes, clear it",
    cancel: "No, keep it",
    cleared: "The list has been cleared",
  },
  help: {
    label: "Emergency help",
    hotline: "Government migrant helpline",
    unverified: "number not yet verified",
  },
  footer: {
    history: "My checks",
    forOfficers: "For officers",
    designSystem: "Design system",
    free: "JachaiPath is always free.",
    notGovernment:
      "JachaiPath is a hackathon project. It is not a government service.",
  },
  notFound: {
    title: "We couldn't find this page",
    body: "The link may be wrong, or the page has moved.",
    home: "Go to the home page",
  },
  channel: {
    social_post: "Social media post",
    offer_letter: "Offer letter",
    chat_message: "Chat message",
    visa_document: "Visa or work permit photo",
  },
}

export default en
