# Roadmap

## Done
- **Model layer:** one interface per task; gpu / cpu / mock profiles chosen by `MODEL_PROFILE`. Every model call is logged (model, profile, latency, outcome).
- **Pipeline:**
  - regex first; the LLM only fills missing fields (JSON schema, Pydantic, one retry, grounded in the text)
  - documents vs ad images routed to the right OCR, with a second OCR read when key fields are missing
- **Backend:**
  - worker service with a jobs table
  - Alembic migrations (existing databases upgrade in place)
  - verdict and coach audio endpoints, coach answer scoring (tap or voice)
  - fuzzy licence match (never high-risk on its own)
  - linked-ads clustering by phone, agency, embeddings and text n-grams
- **Docker:** llama.cpp and worker services, a GPU override and a mock override; Makefile (setup, models, up, test, eval, seed, demo, train, tts-cache); every variable in `.env.example` explained.
- **Tests and eval:**
  - 71 tests
  - eval on `data/eval`, including an image prompt-injection case
  - the web app plays server audio, falling back to the phone's voice

## Next
1. **Add `HF_TOKEN`** (accept the ai4bharat/indic-parler-tts terms on Hugging Face), then run `make models` and `make tts-cache` to get Bangla audio.
2. **Free disk C:** (2 GB left) or move Docker's disk to D:, then build and test the cpu worker image.
3. **Collect real data:**
   - 100+ anonymised phone photos with truth in `data/eval`
   - 250+ labelled ads in `data/labelled`, then run `make train`
   - re-run `make eval`
4. **Measure Bangla speech-to-text** on real recordings from workers.
5. **Replace the demo licence list** with the official one, and verify the Saudi cost ceiling (until then nothing can be "Verified").
6. **Check the voice** (Indian Bengali) with Bangladeshi listeners; tune `TTS_VOICE`.
7. **Optional:** try PaddleOCR-VL-1.5 for ad images once Blackwell support is confirmed.
