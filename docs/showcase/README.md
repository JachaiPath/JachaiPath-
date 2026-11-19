# JachaiPath showcase evidence

## International Jobs Dataset

Open the [live local prediction tool](http://127.0.0.1:13121/docs), expand `POST /predict`, and choose **Try it out**. Enter a job title and description. The saved model returned Part-time for a weekend retail associate example. This optional tool predicts Contractor, Full-time, Internship or Part-time. The worker-facing offer checker uses its own evidence rules.

The supplied archive contains 40,061 listings. Excluding empty labels, duplicate inputs and conflicting labels left 37,478 distinct labelled inputs. The seeded class-stratified split reserved 7,496 for testing, then sampled 8,994 of 29,982 training-pool records (30%). Accuracy was 80.7%, compared with 80.1% for always predicting Full-time. Macro F1 was 0.636 and contractor F1 was the weakest at 0.449. Similar templates can occur across the split. [Metrics](international-job-type.json) · [Kaggle dataset](https://www.kaggle.com/datasets/dilshaansandhu/international-jobs-dataset)

To reproduce, run `python scripts/train_job_type.py ARCHIVE.zip OUT` from the API environment. Set `JOB_TYPE_MODEL` to the resulting `OUT/model.joblib` and start `uvicorn scripts.serve_job_type:app --host 127.0.0.1 --port 13121`. The current machine stores the archive and model under `D:/jachaipath-data/showcase-nov20`.

The Ben-10 comparison finished on the GPU. Word error was 68.8% for the original Whisper model and 69.5% for the fine-tuned checkpoint on the same 40 recordings. The showcase retains the original speech model and offers option confirmation. [Base evaluation](SPEECH_BASE.md) · [Candidate evaluation](SPEECH_CANDIDATE.md)

## Run the offer check

Open the [CPU demo](http://localhost:3000/en/check) or its [Bangla version](http://localhost:3000/bn/check). The CPU stack uses reading models. Port 13120 runs a separate deterministic mock preview.

Start with the [fictional Malaysia poster](../../data/eval/images/g11.jpg). On the measured CPU run it produced **High-risk signals**. The demo agency licence is inactive. Open the evidence card to see the reason and source. Then try one of the four inputs below to show how JachaiPath handles incomplete evidence before sharing or deleting a result.

| Input | Example | Expected result |
|---|---|---|
| Pasted English text | Alpha Demo Recruiting RL-D0142. Saudi Arabia electrician. Total cost 150000 taka. | Could not verify |
| Bangla recruitment poster | [Rendered JPEG](../../data/eval/images/g01.jpg) | Could not verify |
| PDF with selectable text | [Text PDF](inputs/text.pdf) | Could not verify |
| PDF containing an image | [Scanned PDF](inputs/scan.pdf) | Could not verify |

All four checks returned the expected RL-D0142 licence and verdict through the running CPU API. Each submitted check was deleted and its URL subsequently returned 404. The second run took 0.5–1.0 seconds per input on this machine. To repeat the test from the API environment, run `python eval/showcase_formats.py http://api:8000` against a demo instance. The script generates its own inputs.

### Bangla audio

Play the [spoken practice answer](inputs/coach-answer-bn.wav) or [sample uncertainty warning](inputs/warning-bn.wav). Both WAVs are synthetic speech made for this local demo with Meta's pretrained Bengali MMS model, seed 20261119. The generation used “প্রথম উত্তর। বিদ্যুৎ বন্ধ করে নিশ্চিত হবেন যে লাইন বন্ধ।” and “যাচাই করা যায়নি। টাকা দেওয়ার আগে তথ্য যাচাই করুন।” respectively. The model is licensed CC BY-NC 4.0. The two files have received no listener review. [Model and licence](https://huggingface.co/facebook/mms-tts-ben)

The real CPU coach endpoint transcribed the first file and correctly matched option one for question `el-01`. The final words were misheard. The worker's option confirmation remains important. To repeat locally, submit `curl.exe -F "file=@docs/showcase/inputs/coach-answer-bn.wav;type=audio/wav" -F "lang=bn" http://localhost:3000/api/v1/coach/trades/electrician/questions/el-01/answer`.

## Training and testing data

| Task | Data and split | Outcome |
|---|---|---|
| Recruitment-risk wording | EMSCAD job descriptions plus the existing 518 Bangla financial messages. Remove identical normalized texts and conflicting labels, split each source and class 60/20/20, then take a seeded 30% of each EMSCAD training class. Fit on 2,626 ads and 310 Bangla messages. Choose the threshold on validation. | 45 true positives and two false positives among 3,023 held-out examples. The candidate missed 118 of 125 EMSCAD positives and all 12 risky synthetic offers in the wording veto set. Keep this candidate offline. [Metrics](wording-metrics.json) |
| Offer reading and decisions | CPU stack with installed models and written rules. Test all 32 synthetic texts and 28 rendered posters. | Correct verdict on 32/32 texts and 27/28 images. One high-risk image was missed. Image p90 was 9.3 seconds. [CPU evaluation](EVALUATION.md) |
| Printed Bangla OCR | 90 real book-page scans with paired transcriptions, using the existing Tesseract reader. | 18.0% character error rate. These are printed pages, with different conditions from recruitment posters photographed on phones. [Page evaluation](EVALUATION_OCR.md) |
| Cropped synthetic words | bbOCR SynthIndic evaluation shards `eval/0/0_0.tfrecord` and `eval/0/0_1.tfrecord`. Randomly select 100 of 1,024 isolated word crops per shard, seed 20261119. The first shard motivated changing Tesseract segmentation for short, wide images. | Exact words on the first shard rose from 0 to 14. On the second shard they rose from 0 to 15, and character error fell from 99.4% to 76.3%. Full-document scores are more relevant to the showcase. |

## User-supplied screenshots

The project owner supplied five distinct PNG screenshots of English-language offer letters. Several contained visible personal details, including signatures and an ID number. The local test masked identifying areas before sending the images to the CPU API, deleted each resulting check and verified deletion. Original images stay in the local `Real Dataset` folder, excluded from Git and Docker builds. The five have no independently established fraud labels, so they were all reserved for testing.

| Measure | Local CPU result |
|---|---|
| Completed and returned Could not verify | 5/5 |
| Avoided inventing a recruitment fee or Bangladeshi RL number | 5/5 |
| Extracted the displayed salary amount | 2/5 |
| Matched the country reference or correctly left it empty | 2/5, including one letter without a country |

The salary check scores the numeric amount only. The country reference uses visible country mentions and does not independently verify the job location. Australia and the UK are outside the current six-country rule collection. Returning an inconclusive verdict on these screenshots establishes successful handling only. It cannot establish fraud-detection accuracy.

To repeat with the owner's local files, run `python eval/private_offers.py "PATH/Real Dataset" --api http://localhost:3000/api` in the API environment. The test recognizes the five reviewed images by content hash before applying the matching privacy masks.

A separate test used an archived BOESL circular. The CPU pipeline returned Could not verify and failed to extract Fiji. The job listing records a closed vacancy. Its application charge and the amounts in the circular have different meanings. [Official listing](https://brms.boesl.gov.bd/jobs/2468) · [BOESL circular](https://brms.boesl.gov.bd/uploads/public/document/job_post/efGSah2hbf00qCgQDdnQwJmCzcgnET0XO3bwc5ep.pdf)

The classifier's test split excludes exact duplicates. Similar templates and shared employers can still occur across splits. The release still requires independently reviewed Bangladeshi offers and real phone photos. Preserve the evidence source and retrieval date when checking an agency licence or fee.

## Reproduce the experiments

- Obtain the [EMSCAD archive](https://www.kaggle.com/datasets/shivamb/real-or-fake-fake-jobposting-prediction) and run `python scripts/train_showcase_wording.py /path/to/emscad.zip /path/to/candidate` from the API environment. The archive SHA-256, counts by class and source, and random seed are in the metrics. [Original study](https://doi.org/10.3390/fi9010006)
- From the repository root run `python scripts/prepare_ben10.py DATA/ben10`. It pins the publisher revision, deduplicates transcripts, prioritizes the official validation split, samples training by district and writes per-record audio hashes. The manifest contains 4,002 training clips and 40 each for validation and testing. The sample covers ten named districts. Speakers may repeat across splits. [Bengali.AI Ben-10, CC0](https://huggingface.co/datasets/bengaliAI/Ben-10)
- In the GPU worker environment run `python scripts/finetune_stt.py --ben10 DATA/ben10 --output-root OUT --epochs 1 --batch 2 --last-decoder-layer --defer-conversion`. Nine selected transcripts exceeded the decoder limit, leaving 3,993 training clips. Only the final decoder layer was updated. Validation loss fell from 1.3364 to 0.9933. [Training log](speech-training.json)
- Convert the checkpoint in a separate process with `python -m ctranslate2.converters.transformers --model OUT/whisper-bn-dialect-hf --output_dir OUT/final-ct2 --quantization float16 --copy_files tokenizer.json`. In the CPU worker environment run `python eval/stt_eval.py --dir OUT/whisper-bn-dialect-hf --model-dir OUT/final-ct2 --source Ben-10 --speakers "Regional speech" --out SPEECH_CANDIDATE.md`. Repeat with the base model and a separate output file. Keep the audio directory mounted under the same path as during training.
- For the printed-page evaluation run `python eval/ocr_eval.py --dir DATA/bn-ocr --limit 90` inside the API image. [Printed Bangla benchmark, CC BY 4.0](https://doi.org/10.17632/n57phs3k4t.1)
- For the cropped-word benchmark install `tfrecord==1.14.6` in the benchmark environment, obtain the shard and `bn.json` from the publisher, then run `python eval/bbocr_words.py SHARD VOCAB`. [bbOCR SynthIndic](https://www.kaggle.com/datasets/ocrteamriad/tfrs2-synthindic)
