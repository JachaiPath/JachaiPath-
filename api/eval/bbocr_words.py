"""Evaluate the installed Tesseract reader on a random sample of a bbOCR SynthIndic eval shard."""
import argparse
import io
import json
import random
import tempfile
from collections import Counter
from pathlib import Path

from PIL import Image
try:
    from .ocr_eval import cer
except ImportError:  # allow direct execution from api/eval
    from ocr_eval import cer
from tfrecord.reader import tfrecord_loader
from app.ml.docs_ocr import TesseractDocOCR


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shard", type=Path)
    parser.add_argument("vocab", type=Path)
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()
    vocab = json.loads(args.vocab.read_text(encoding="utf-8"))["vocab"]
    rows = list(tfrecord_loader(str(args.shard), None, {"image": "byte", "label": "byte"}))
    chosen = random.Random(20261119).sample(rows, min(len(rows), args.limit))
    engine = TesseractDocOCR()
    errors = chars = matches = 0
    outcomes = Counter()
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "word.png"
        for row in chosen:
            label = [vocab[int(i)] for i in bytes(row["label"]).split()]
            truth = "".join(c for c in label if c not in {"sep", "pad", "blank"})
            with Image.open(io.BytesIO(bytes(row["image"]))) as image:
                image.save(p)
            result = engine.read_image(p)
            outcomes[result.outcome] += 1
            distance, length = cer(result.text, truth)
            errors += distance
            chars += length
            matches += distance == 0
    print(json.dumps(dict(shard=args.shard.name, pool=len(rows), tested=len(chosen), seed=20261119,
                          exact=matches, outcomes=outcomes, characterErrors=errors, referenceCharacters=chars, cer=errors/chars)))


if __name__ == "__main__":
    main()
