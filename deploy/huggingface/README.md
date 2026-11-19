---
title: JachaiPath
emoji: 🧭
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: Check an overseas job offer before paying (Bangla/English)
---

# JachaiPath (যাচাইপথ)

Helps Bangladeshi migrant workers check an overseas job offer **before they pay**. Upload a photo, PDF or text of
the offer. JachaiPath reads it, checks the agency licence, the cost against the legal limit, route warnings and
pressure wording, and explains the result in Bangla or English with the evidence behind it.

**This Space is a demo.**
- Agencies and licence numbers are **fictional** (names contain "Demo", licences start `RL-D`). Try the built-in samples.
- Real-world figures (the Saudi cost limit, the hotline) are marked *unverified* until checked against their sources.
- The staff area is switched off here. Data lives in a temporary database and is wiped when the Space restarts.
- Uploaded images are deleted after the check unless you choose to keep them; ID, passport and phone numbers are
  redacted before anything is stored.

There are only three results: **Verified**, **Could not verify** and **High-risk signals**. Models only read the offer;
written rules make every decision, and anything unclear gives "Could not verify", never a guess.

## Models (cpu profile, free CPU hardware)
| Task | Model |
|---|---|
| Field extraction | Qwen3.5-4B Q4_K_M (unsloth GGUF, llama.cpp) |
| Document OCR | Tesseract 5 (Bangla + English) |
| Ad-image OCR | EasyOCR (Bengali + English) |
| Speech to text (coach answers) | OmiKhan/bangla-asr-whisper-medium (CTranslate2 int8) |
| Embeddings | intfloat/multilingual-e5-small |

On 2 CPU cores a photo check takes about 5–30 seconds; the first check after a restart is slower while models load.
Server voice is not available on this hardware; the app falls back to the phone's own voice.

## Source and credits
Full project, documentation and evaluation reports: see `PROJECT_README.md` and `docs/` in this repository.
Data credits: Financial scams detection dataset (Mendeley Data, doi:10.17632/znsk27yk3h.2, CC BY 4.0), used to
train the wording classifier, which is kept informational only. The showcase WAVs in `docs/showcase/inputs` were
made with facebook/mms-tts-ben (CC BY-NC 4.0).
