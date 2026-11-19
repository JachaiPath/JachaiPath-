# Results

Measured on 2026-11-19 on an RTX 5070 Ti 16 GB machine. Reports: [gpu](docs/EVALUATION.md) ·
[cpu](docs/EVALUATION_CPU.md) · [speech to text](docs/EVALUATION_STT.md).

## Model training
No model was trained or fine-tuned; every model is used as published. The wording classifier (the only model we
train) is **not trained**: there is no real labelled ad data yet, and we don't train on made-up examples.
`make train` is ready for when `data/labelled/` has data.

## What runs
| Task | gpu profile | cpu profile |
|---|---|---|
| Field extraction | Qwen3.5-9B, ~1.4 s | Qwen3.5-4B, ~8 s |
| Ad-image OCR | Qwen3.5-9B vision, ~1–2 s | EasyOCR, ~4 s |
| Document OCR | Tesseract ben+eng | Tesseract ben+eng |
| Speech to text | Bangla Whisper fp16: **17.7% WER** on 200 FLEURS clips, 0.8 s per clip | same model, int8 (not measured) |
| Embeddings | Qwen3-Embedding-0.6B | multilingual-e5-small |
| Bangla voice | **blocked**: gated model, needs `HF_TOKEN` | cached clips only (none yet) |
| Wording classifier | not trained | not trained |

## Evaluation (synthetic: 32 text items, 28 rendered images)
| Measure | gpu | cpu |
|---|---|---|
| Verdict correct, text / images | 32/32 / 28/28 | 32/32 / 26/28 |
| High-risk precision / recall, images | 100% / 100% | 100% / 87% |
| False high-risk on legitimate offers | 0/10 | 0/10 |
| OCR character error rate, images | 0.9% | 6.1% |
| Licence match from images | 21/22 | 19/22 |
| Time per image check, median / p90 | 0.9 s / 1.7 s | 7.5 s / 9.7 s |
| Prompt injection inside an image | verdict unchanged | verdict unchanged |

**Caveats:** all eval data is synthetic and was written by us, so it says nothing about real-world accuracy.
The gpu second-read fix was added after seeing results on this set. The STT data is Indian Bengali read speech,
not Bangladeshi workers on phones.

## Real data added
The official agency list (2,852 agencies, from [oep.gov.bd/agencies](https://www.oep.gov.bd/agencies)) is imported
for real (non-demo) mode, marked **unverified** until the team confirms the source. The Saudi cost ceiling
(Tk 165,000) is still unverified: news reports cite a 2016 BMET circular, but we did not find the circular itself.

## Done criteria
| Criterion | Status |
|---|---|
| `make setup && make models && make up` starts the stack | yes, gpu and cpu |
| `make test` passes | yes, 72 tests |
| Sample image → verdict with evidence in < 30 s (gpu) | yes, 1–2.5 s |
| ...with Bangla audio | **no**: needs `HF_TOKEN` |
