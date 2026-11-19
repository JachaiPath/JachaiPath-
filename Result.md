# Results

Measured on 2026-11-19, gpu profile (RTX 5070 Ti 16 GB). Full report: [docs/EVALUATION.md](docs/EVALUATION.md).

## Model training
No model was trained. Every model is used as published (downloaded, not fine-tuned). The only model we train ourselves,
the wording classifier, is **not trained**: there is no real labelled ad data yet, and we don't train on made-up
examples. The training script works and is tested; add data to `data/labelled/`, then run `make train`.

## What runs
| Task | Model | Status |
|---|---|---|
| Field extraction | Qwen3.5-9B Q4_K_M (llama.cpp, CUDA) | working, ~1.4 s per call |
| Ad-image OCR | Qwen3.5-9B vision | working, ~1–2 s per image |
| Document OCR | Tesseract 5 ben+eng | working |
| Speech to text | Bangla Whisper medium (CTranslate2 fp16) | runs on the GPU; Bangla accuracy not measured here |
| Embeddings | Qwen3-Embedding-0.6B | working |
| Bangla voice | indic-parler-tts | **blocked**: gated model, needs `HF_TOKEN` in `.env` |
| Wording classifier | TF-IDF + logistic regression | not trained (no labelled data) |

VRAM in use with everything loaded: about 9.4 GB of 16 GB.

## Evaluation (synthetic data: 32 text items, 28 rendered images)
| Measure | Result |
|---|---|
| Verdict correct (text / images) | 32/32 / 28/28 |
| High-risk precision / recall (images) | 100% / 100% |
| False high-risk on legitimate offers | 0/10 |
| OCR character error rate (images) | 0.9% (4.5% before the second-read fix) |
| Licence match from images | 21/22 |
| "Could not verify" rate | 46–47% |
| Time per image check, median / p90 | 0.9 s / 1.7 s |
| Prompt injection inside an image | verdict unchanged (2/2) |

**Caveat:** all data is synthetic and was written by the developer, so these numbers say nothing about real-world
accuracy. The second-read fix was added after seeing results on this same set.

## Done criteria
| Criterion | Status |
|---|---|
| `make setup && make models && make up` starts the gpu stack | yes |
| `make test` passes | yes, 71 tests (in Docker) |
| Sample image gives a verdict with evidence in under 30 s (gpu) | yes, 1–2.5 s |
| ...with Bangla audio | **no**: needs `HF_TOKEN` for the gated TTS model |
| cpu profile | code done and tested without models; its worker image not built (disk C: full) |
