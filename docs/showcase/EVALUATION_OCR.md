# OCR evaluation (printed Bangla pages)

Generated 2026-11-19 by `api/eval/ocr_eval.py`.

- **Data:** 90 page images from the Dataset for Bangla Text Detection and Recognition (Mendeley Data, doi:10.17632/n57phs3k4t.1, CC BY 4.0): pages 1 and 5 of every book in it (novels, stories, school books), with the typed text from the paired Word file as the reference.
- **Measure:** character error rate with all whitespace removed (layout is not scored). Clean book scans: easier than phone photos of posters, harder than our synthetic renders.

| Engine | Pages | Character error rate | Median time per page |
|---|---|---|---|
| Tesseract 5 ben+eng | 90 | **18.0%** (20023 / 111543) | 1.0 s |

Vision and EasyOCR rows appear only when that engine is available in the profile that ran this.
