# Speech-to-text evaluation (Bangla)

Generated 2026-11-19 by `api/eval/stt_eval.py`, profile `gpu` (cuda, float16).

- **Model:** `final-ct2` (OmiKhan/bangla-asr-whisper-medium, CTranslate2 float16), run by faster-whisper (beam 5, voice-activity filter), the same settings the coach endpoint uses.
- **Data:** 40 clips (11.1 minutes) from Ben-10 held-out validation subset: the first 40 files by file name. Regional speech. Speaker overlap with pretraining is unknown.
- **Normalisation:** Unicode NFC, lower case, punctuation (incl. ।) removed, spaces collapsed. No spelling-variant merging.

| Measure | Result |
|---|---|
| Word error rate | **69.5%** (1020 / 1468 words) |
| Character error rate | 43.4% (2697 / 6220 characters) |
| Model load time in this evaluation process | 5.4 s |
| Transcription time per clip, median | 2.36 s |
| Real-time factor (processing / audio) | 0.253 |

| Region | Clips | Word error rate |
|---|---|---|
| barishal | 4 | 72.1% |
| chittagong | 4 | 107.0% |
| habiganj | 4 | 74.7% |
| kishoreganj | 4 | 82.6% |
| narail | 4 | 64.7% |
| narsingdi | 4 | 49.7% |
| rangpur | 4 | 63.6% |
| sandwip | 4 | 85.3% |
| sylhet | 4 | 67.2% |
| tangail | 4 | 36.4% |

## Five worst clips

| Clip | WER | Reference | Heard |
|---|---|---|---|
| /showcase/ben10/valid_chittagong (122).wav | 125% | গিয়া গইজজেদে ন অনে দে ন নে আই কি হইতো চাইর ইয়ান ন বুজের তুই আগে আর হতা বুজিততো চা | এল্ফি তো গিয়া গইরা দিতাম না এল্ফিতের খাতায় গিয়া গইরা দিতাম না শেল্টারে আনা যাইতাম না মা |
| /showcase/ben10/valid_chittagong (131).wav | 123% | এ বন্দু কেলাইত ন জানি বন্দু কেলাবিদেনা তুই আজিয়া আয় কুড়ি টিয়ার দর সুদানির ফুয়া আইচ্ছা | কেলা ফিতায় না তুই ইয়া দিয়া আয় কোন টিয়া দর খরছি তানি তুই আর দিয়া আইচ্ছা টিয়া ছাড়া এ |
| /showcase/ben10/valid_kishoreganj (36).wav | 114% | এই ভাই আইতাছে কও ভাইরে কই দেখলি | হুম খইতে পাইতেছে কু হেই পেয়েছে খইতে কয় দেখলি |
| /showcase/ben10/valid_chittagong (140).wav | 113% | আইচছা তুই ইতারলাই হতা হই চাইস ইতারার গুষ্টিরতুন হইদিয়া আছেদে বাঙালির লাই সুন্দর গরি ন মিশ | বালা গেলাম আল্লাহ আইচ্ছা তুই ইতালা ইতালা ইতালা ইতালা খতা হইসাই ইতারার গোষ্ঠীত্ব খইদি আছে য |
| /showcase/ben10/valid_kishoreganj (145).wav | 96% | নানি ও আইচ্চা আইলে আইন হোউরির নানি এরে বুইড়া মানুষ আম্নে আইন ওয়াজেদ বাইয়া আইন এর লাইজ্ঞ | ও আচ্ছা এই বোতলের নানি ও আচ্ছা আইলা আইলা হোয়াইলা হোয়াইলা ফিরে মানুষ সামনে আইলা কি হইছে ব |

Real use needs a test on recordings from workers (phones, noise, Bangladeshi accents): see Roadmap.md.
