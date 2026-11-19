---
title: JachaiPath
emoji: 🧭
colorFrom: blue
colorTo: indigo
sdk: static
app_file: index.html
pinned: false
short_description: Check an overseas job offer before paying (Bangla/English)
---

# JachaiPath (যাচাইপথ): light demo

Helps Bangladeshi migrant workers check an overseas job offer **before they pay**: the agency licence, the cost
against the legal limit, route warnings and pressure wording, explained in Bangla or English with the evidence.

**How this Space works:** it is a static page. The JachaiPath rules (the same Python code as the full app) run in
your browser with [Pyodide](https://pyodide.org); photos are read in your browser with
[tesseract.js](https://tesseract.projectnaptha.com) (Bangla + English). No text or photo is sent anywhere.

**Demo only.**
- Agencies and licence numbers are fictional (names contain "Demo", licences start `RL-D`).
- Real-world figures (the Saudi cost limit, the hotline) are marked *unverified* until checked against their sources.
- There are only three results: **Verified**, **Could not verify** and **High-risk signals**. Anything unclear gives "Could not verify", never a guess.

**Not in this light version:** the server models of the full app (Qwen3.5 field extraction, vision OCR, Bangla
speech-to-text and voice, embeddings), the staff area and saved results. Without the language model, a few
fields that only it can find are missing, which makes "Could not verify" more likely than in the full app.
