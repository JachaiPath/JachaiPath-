# Roadmap

## Done
- **Model layer:** gpu / cpu / mock profiles behind one interface per task; every model call logged.
- **Pipeline:** regex first, then the LLM (schema, validation, retry, grounding); documents vs ad images routed to the right OCR, with a second read when key fields are missing.
- **Backend:** worker + jobs, migrations, audio and coach endpoints, fuzzy licence match, linked-ads clustering.
- **Tooling:** Docker (llm, worker, gpu and mock overrides), Makefile, documented `.env.example`; 72 tests.
- **Measured:** both gpu and cpu profiles end to end, and Bangla speech-to-text (17.7% WER on FLEURS).
- **Official agency list:** 2,852 agencies imported for real mode (`scripts/import_licence_list.py`), marked unverified.
- **Disk fixes:** cleared caches on C:; fixed the cpu image (torchvision, EasyOCR home folder).

## Next
1. **Add `HF_TOKEN`** (accept the ai4bharat/indic-parler-tts terms), then run `make models` and `make tts-cache` for Bangla audio. *Needs you.*
2. **Free space on C:** (about 3 GB left) or move Docker's disk to D: (Docker Desktop → Settings → Resources → Advanced). Rebuilding the gpu image needs about 10 GB. The stack is currently running the cpu profile; `make up` brings back gpu after that.
3. **Confirm sources:**
   - that oep.gov.bd is the authoritative BMET list and reuse is allowed, then mark its rows verified
   - find the Saudi cost-ceiling circular, then mark it verified ("Verified" results become possible)
4. **Collect real data:** 100+ anonymised offer photos in `data/eval`, 250+ labelled ads in `data/labelled`; then `make train` and `make eval`.
5. **Test speech-to-text and the voice with Bangladeshi workers** on their own phones; tune `TTS_VOICE`.
6. **Optional:** try PaddleOCR-VL-1.5 for ad images (skipped: needs disk space, Blackwell support unconfirmed).
