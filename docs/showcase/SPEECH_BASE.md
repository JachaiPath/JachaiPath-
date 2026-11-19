# Speech-to-text evaluation (Bangla)

Generated 2026-11-19 by `api/eval/stt_eval.py`, profile `gpu` (cuda, float16).

- **Model:** `speech-base-ct2` (OmiKhan/bangla-asr-whisper-medium, CTranslate2 float16), run by faster-whisper (beam 5, voice-activity filter), the same settings the coach endpoint uses.
- **Data:** 40 clips (11.1 minutes) from Ben-10 held-out validation subset: the first 40 files by file name. Regional speech. Speaker overlap with pretraining is unknown.
- **Normalisation:** Unicode NFC, lower case, punctuation (incl. ।) removed, spaces collapsed. No spelling-variant merging.

| Measure | Result |
|---|---|
| Word error rate | **68.8%** (1010 / 1468 words) |
| Character error rate | 42.8% (2665 / 6220 characters) |
| Model load time in this evaluation process | 6.2 s |
| Transcription time per clip, median | 3.52 s |
| Real-time factor (processing / audio) | 0.239 |

| Region | Clips | Word error rate |
|---|---|---|
| barishal | 4 | 70.4% |
| chittagong | 4 | 103.5% |
| habiganj | 4 | 75.3% |
| kishoreganj | 4 | 76.7% |
| narail | 4 | 54.9% |
| narsingdi | 4 | 51.5% |
| rangpur | 4 | 68.2% |
| sandwip | 4 | 78.8% |
| sylhet | 4 | 71.8% |
| tangail | 4 | 41.0% |

## Five worst clips

| Clip | WER | Reference | Heard |
|---|---|---|---|
| /showcase/ben10/valid_chittagong (140).wav | 128% | আইচছা তুই ইতারলাই হতা হই চাইস ইতারার গুষ্টিরতুন হইদিয়া আছেদে বাঙালির লাই সুন্দর গরি ন মিশ | বালা গেলাম আল্লাহ আচ্ছা তুই তারা বাঙালি খুন ইতারা ইতারা হইতা হইছাস ইতারার গোষ্ঠীত্ব হই দিয |
| /showcase/ben10/valid_chittagong (131).wav | 115% | এ বন্দু কেলাইত ন জানি বন্দু কেলাবিদেনা তুই আজিয়া আয় কুড়ি টিয়ার দর সুদানির ফুয়া আইচ্ছা | টিয়ান্ড ধরেন না কেলা ভিজায় না তুই আয় কোন টিয়ান্ড ধরেন না তুই আর দিয়া আচ্ছা টিয়া ছাড় |
| /showcase/ben10/valid_rangpur (3).wav | 100% | একনা কিছছু আটবার না খালি খাইবেই | ভাত আন্দিলে তোমার দেয় না খালি খাইবেই খালি খাইবেই |
| /showcase/ben10/valid_kishoreganj (36).wav | 100% | এই ভাই আইতাছে কও ভাইরে কই দেখলি | হুম কইতে হইতেছে কো এই পেয়েছে কইতে কই দেখলি |
| /showcase/ben10/valid_kishoreganj (176).wav | 96% | এই কলেজো ফরে এই ছেরারা বাড়ি ওয়ালডা সাম্নেই মুহো বাড়ির মুহোগিয়া ছেরারা বাড়ির ওয়ালডাত  | কলেজে পড়ে এই ছেড়ারা বাড়ির ওয়ালডা সামনেই মুখোগা বাগবা মুখোগা ছেড়ারা বাড়ির ওয়ালডা আর  |

Real use needs a test on recordings from workers (phones, noise, Bangladeshi accents): see Roadmap.md.
