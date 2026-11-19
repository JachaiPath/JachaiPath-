# Speech-to-text evaluation (Bangla)

Generated 2026-11-19 by `api/eval/stt_eval.py`, profile `gpu` (cuda, float16).

- **Model:** OmiKhan/bangla-asr-whisper-medium, converted to CTranslate2 float16, run by faster-whisper (beam 5, voice-activity filter), the same settings the coach endpoint uses.
- **Data:** 190 clips (5.8 minutes) from Bangla Regional Dialects Speech Dataset, Mendeley Data, doi:10.17632/777wsgjgtm.1 (CC BY 4.0), sentences 10 and 40 of every category: the first 190 files by file name. Speakers from Barishal, Chittagong, Noakhali, Rangpur and Sylhet (Bangladesh), clean recordings; references are standard-Bangla transcripts, so dialect words count as errors.
- **Normalisation:** Unicode NFC, lower case, punctuation (incl. ।) removed, spaces collapsed. No spelling-variant merging.

| Measure | Result |
|---|---|
| Word error rate | **71.2%** (573 / 805 words) |
| Character error rate | 49.4% (1749 / 3540 characters) |
| Model load time (once per job in the app) | 12.8 s |
| Transcription time per clip, median | 0.20 s |
| Real-time factor (processing / audio) | 0.125 |

| Region | Clips | Word error rate |
|---|---|---|
| barishal | 38 | 55.9% |
| chittagong | 38 | 82.6% |
| noakhali | 38 | 82.0% |
| rangpur | 38 | 77.0% |
| sylhet | 38 | 58.4% |

## Five worst clips

| Clip | WER | Reference | Heard |
|---|---|---|---|
| syl_16_sentence_10.wav | 200% | লিফট বন্ধ | লিফ থাম করেন না |
| ran_11_sentence_40.wav | 175% | আপনার হোমওয়ার্ক কত পৃষ্ঠা | তোমারও বাড়ির কাজ কয় পৃষ্ঠ হইছে বাহে |
| ran_18_sentence_40.wav | 167% | এটা সত্যিই বিরক্তিকর | তোমাকে না ভালোই লাগেছিল না |
| ran_04_sentence_40.wav | 167% | আর কিছু লাগবে | তুমি তুমি কি আরো কিছু নিবে |
| noa_07_sentence_10.wav | 167% | সার দেওয়া হয়েছে | অন্যের বাবা কোন কাজ করে |

Real use needs a test on recordings from workers (phones, noise, Bangladeshi accents): see Roadmap.md.
