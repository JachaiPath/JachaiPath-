# Speech-to-text evaluation (Bangla)

Generated 2026-11-19 by `api/eval/stt_eval.py`, profile `gpu` (cuda, float16).

- **Model:** OmiKhan/bangla-asr-whisper-medium, converted to CTranslate2 float16, run by faster-whisper (beam 5, voice-activity filter), the same settings the coach endpoint uses.
- **Data:** 200 clips (44.3 minutes) from Google FLEURS bn_in test split (CC BY 4.0): the first 200 test files by file name. Read speech by Indian Bengali speakers: not Bangladeshi workers, not phone-quality, not answers to coach questions. The model's authors list FLEURS among their test sets (not training sets) and report 15.60% WER on it; we did not check their claim beyond this run.
- **Normalisation:** Unicode NFC, lower case, punctuation (incl. ।) removed, spaces collapsed. No spelling-variant merging.

| Measure | Result |
|---|---|
| Word error rate | **17.7%** (663 / 3746 words) |
| Character error rate | 5.8% (1200 / 20843 characters) |
| Model load time (once per job in the app) | 8.8 s |
| Transcription time per clip, median | 0.79 s |
| Real-time factor (processing / audio) | 0.100 |

## Five worst clips

| Clip | WER | Reference | Heard |
|---|---|---|---|
| 12124427462066580817.wav | 107% | ৮০২ ১১এন স্ট্যান্ডার্ডটি ২ ৪ গিগাহার্জ এবং ৫ ০ গিগাহার্জ কম্পাঙ্ক দুইটির উপরই কার্যকর | 202011 এগারো এন স্ট্যান্ডার্ডটি দুই দশমিক চার গিগা হার্জ এবং পাঁচ দশমিক শূন্য গিগা হার্জ ক |
| 12471490302288645579.wav | 73% | একটি সত্যিকার অদৃশ্য দল লারসন এবং লফাস্তো ১৯৮৯ p১০৯ এর উপস্থিতিও অপার্থিব দলের অনন্য উপাদা | 1000 এর উপস্থিতি ও অপার্থিব দলের অনন্য উপাদান |
| 13708303818107863688.wav | 70% | বেস স্টেশনটিতে ডুয়াল রেডিও থাকায় এটি 802 11a 802 11b and 802 11g এর সাথে ব্যাকওয়ার্ড কম | 8000 বি এন্ড82200 জি এর সাথে ব্যাকওয়ার্ড কম্পিটিবল হিসেবে কাজ করবে |
| 10133515389098801664.wav | 62% | আনুষ্ঠানিকভাবে ফকল্যান্ডস এর মুদ্রা হল ফকল্যান্ড পাউন্ড এফকেপি যার মান 1 ব্রিটিশ পাউন্ড জি | আনুষ্ঠানিকভাবে ফোকল্যান্ডস এর মুদ্রা হলো ফোকল্যান্ড পাউন্ড এফ কে পি যার মান এক ব্রিটিশ পাউ |
| 12354743572248860350.wav | 58% | যে সময়কালে ঘটনাগুলি ঘটেছিল সেই সময়কালকে সাধারণ ভাবে ইউরোপীয় ইতিহাসের অধ্যায়ে 11 12 ও 1 | যে সময়কালে ঘটনাগুলি ঘটেছিল সেই সময়কালে সাধারণভাবে ইউরোপীয় ইতিহাসের অধ্যায় এগারো বারো ও |

Real use needs a test on recordings from workers (phones, noise, Bangladeshi accents): see Roadmap.md.
