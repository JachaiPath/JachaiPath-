"""Fine-tune the Bangla Whisper model on Bangladeshi regional dialects (gpu).

    make finetune-stt        (gpu worker image; DIALECT_DIR mounted at /data/dialects)

Data: Bangla Regional Dialects Speech Dataset (Mendeley Data, doi:10.17632/777wsgjgtm.1,
CC BY 4.0): Barishal, Chittagong, Noakhali, Rangpur and Sylhet speakers, each sentence with its
standard-Bangla transcript (metadata.csv), "Fully processed" clips.

Split by SENTENCE (category + sentence number), not by clip: a test sentence is never seen in
training in any region. 80% train / 5% validation / 15% test, fixed hash. The test list is
written next to the model, and docs/EVALUATION_STT_FINETUNE.md compares base vs fine-tuned on it.

Training: the encoder (acoustics) is frozen; the decoder learns to write dialect speech as
standard Bangla. bf16 autocast, AdamW, a few epochs, the best validation loss is kept.
Output: MODELS_DIR/whisper-bn-dialect-hf (transformers) + whisper-bn-dialect-ct2 (faster-whisper).
The original model is never modified; the app uses the fine-tuned one only with STT_MODEL=dialect.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import random
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ml import catalog  # noqa: E402
from app.ml.stt import load_audio  # noqa: E402

SEED = 20261119


def split_of(cat: int, sent: str) -> str:
    h = int(hashlib.sha256(f"{cat}:{sent}".encode()).hexdigest(), 16) % 100
    return "test" if h < 15 else "val" if h < 20 else "train"


def collect(root: Path) -> list[dict]:
    base = root / "Bangla Regional Voice Dataset"
    meta = {}
    for r in csv.DictReader(open(base / "metadata.csv", encoding="utf-8-sig")):
        m = re.search(r"/([a-z]+)_cate_?(\d+)/(sentence_\d+)\.wav$", r["audio_path"].replace(" ", ""), re.I)
        if m:
            meta[(m.group(1).lower(), int(m.group(2)), m.group(3))] = (r["transcript"].strip(), r["region"])
    items = []
    for wav in sorted(base.rglob("Fully processed*/**/*.wav")):
        m = re.match(r"([a-z]+)_cate\s*_?(\d+)", wav.parent.name.replace(" ", ""), re.I)
        key = (m.group(1).lower(), int(m.group(2)), wav.stem) if m else None
        if key in meta and meta[key][0]:
            items.append({"path": str(wav), "text": meta[key][0], "region": meta[key][1],
                          "split": split_of(key[1], key[2]), "name": f"{key[0]}_{key[1]:02d}_{key[2]}.wav"})
    return items


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=Path("/data/dialects"))
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--lr", type=float, default=1e-5)
    ap.add_argument("--max-train", type=int, default=0, help="0 = all")
    ap.add_argument("--ben10", type=Path, help="Directory prepared by scripts/prepare_ben10.py")
    ap.add_argument("--output-root", type=Path, help="Separate directory for the candidate weights")
    ap.add_argument("--last-decoder-layer", action="store_true")
    ap.add_argument("--defer-conversion", action="store_true",
                    help="Save the training checkpoint and run CTranslate2 conversion separately")
    args = ap.parse_args()

    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    random.seed(SEED)
    torch.manual_seed(SEED)
    source = "Bangla Regional Dialects Speech Dataset, Mendeley Data, doi:10.17632/777wsgjgtm.1 (CC BY 4.0)"
    if args.ben10:
        import soundfile as sf
        source = "bengaliAI/Ben-10 ec1613b, stratified 30% training sample, CC0"
        items = []
        for row in json.loads((args.ben10 / "manifest.json").read_text(encoding="utf-8")):
            path = args.ben10 / row["name"]
            if row["split"] == "train" and sf.info(path).duration > 30:
                continue  # Whisper takes a 30-second window. Longer transcripts lack segment timestamps.
            reference = " ".join(row["text"].replace("<>", " ").split())
            if reference:
                items.append({**row, "text": reference, "path": str(path)})
    else:
        items = collect(args.data)
    train = [i for i in items if i["split"] == "train"]
    val = [i for i in items if i["split"] == "val"]
    test = [i for i in items if i["split"] == "test"]
    if args.max_train:
        train = random.sample(train, min(args.max_train, len(train)))
    print(f"clips: train {len(train)}, val {len(val)}, test {len(test)}", flush=True)
    if len(train) < 200:
        print("not enough data downloaded")
        return 2

    src = catalog.path(catalog.WHISPER_HF)
    output_root = args.output_root or catalog.models_root()
    out_hf = output_root / "whisper-bn-dialect-hf"
    out_ct2 = output_root / "whisper-bn-dialect-ct2"
    proc = WhisperProcessor.from_pretrained(src)
    tok = proc.tokenizer
    tok.set_prefix_tokens(language="bengali", task="transcribe")
    model = WhisperForConditionalGeneration.from_pretrained(
        src, dtype=torch.bfloat16 if args.last_decoder_layer else torch.float32
    ).to("cuda")
    model.config.forced_decoder_ids = None
    model.generation_config.forced_decoder_ids = None
    def fits_decoder(row):
        return len(tok(row["text"]).input_ids) <= model.config.max_target_positions

    selected = len(train)
    train = [row for row in train if fits_decoder(row)]
    val = [row for row in val if fits_decoder(row)]
    print(f"usable training clips: {len(train)} of {selected} within decoder length", flush=True)
    for p in model.model.encoder.parameters():
        p.requires_grad = False
    if args.last_decoder_layer:
        model.requires_grad_(False)
        model.model.decoder.layers[-1].float().requires_grad_(True)
    trainable = [p for p in model.parameters() if p.requires_grad]
    print(f"trainable parameters: {sum(p.numel() for p in trainable) / 1e6:.0f} M (decoder); encoder frozen", flush=True)
    opt = torch.optim.AdamW(trainable, lr=args.lr, weight_decay=0.01)
    steps_total = args.epochs * math.ceil(len(train) / args.batch)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 50) * max(0.0, 1 - s / steps_total))
    start_id = model.config.decoder_start_token_id

    def batch_tensors(batch):
        feats = proc.feature_extractor([load_audio(Path(b["path"])) for b in batch], sampling_rate=16000,
                                       return_tensors="pt").input_features.to("cuda", torch.bfloat16)
        lab = tok([b["text"] for b in batch], padding=True, return_tensors="pt")
        labels = lab.input_ids.masked_fill(lab.attention_mask.eq(0), -100)
        if (labels[:, 0] == start_id).all():
            labels = labels[:, 1:]
        return feats, labels.to("cuda")

    def val_loss() -> float:
        model.eval()
        tot, n = 0.0, 0
        with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
            for i in range(0, len(val), args.batch):
                f, l = batch_tensors(val[i:i + args.batch])
                tot += model(input_features=f, labels=l).loss.item() * len(f)
                n += len(f)
        model.train()
        return tot / max(1, n)

    log = {"base_val_loss": round(val_loss(), 4), "epochs": []}
    print(f"validation loss before training: {log['base_val_loss']}", flush=True)
    best, step, started = float("inf"), 0, time.time()
    model.train()
    for ep in range(args.epochs):
        random.shuffle(train)
        run = 0.0
        for i in range(0, len(train), args.batch):
            f, l = batch_tensors(train[i:i + args.batch])
            with torch.autocast("cuda", dtype=torch.bfloat16):
                loss = model(input_features=f, labels=l).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(trainable, 1.0)
            opt.step()
            sched.step()
            opt.zero_grad(set_to_none=True)
            run += loss.item()
            step += 1
            if step % 50 == 0:
                print(f"  epoch {ep + 1} step {step}/{steps_total} loss {run / 50:.3f} ({int(time.time() - started)} s)", flush=True)
                run = 0.0
        vl = val_loss()
        log["epochs"].append({"epoch": ep + 1, "val_loss": round(vl, 4)})
        print(f"epoch {ep + 1}: validation loss {vl:.4f}", flush=True)
        if vl < best:
            best = vl
            model.save_pretrained(out_hf, safe_serialization=True)
            proc.save_pretrained(out_hf)
    log.update({"best_val_loss": round(best, 4), "train_clips": len(train), "val_clips": len(val), "test_clips": len(test),
                "lr": args.lr, "batch": args.batch, "minutes": round((time.time() - started) / 60, 1),
                "data": source, "seed": SEED, "selected_before_token_filter": selected,
                "base_model": catalog.WHISPER_HF.repo,
                "frozen": "all except final decoder layer" if args.last_decoder_layer else "encoder"})
    (out_hf / "training.json").write_text(json.dumps(log, indent=2, ensure_ascii=False), encoding="utf-8")
    # test split as a FLEURS-style folder for eval/stt_eval.py (paths only; audio stays in the dataset folder)
    with open(out_hf / "test.tsv", "w", encoding="utf-8", newline="") as fh:
        csv.writer(fh, delimiter="\t").writerows([[t["name"], t["path"], t["text"], t["region"]] for t in test])
    if args.defer_conversion:
        print(f"Training checkpoint saved to {out_hf}")
        return 0
    del model, opt
    torch.cuda.empty_cache()
    tmp = out_ct2.with_name(out_ct2.name + ".tmp")
    copy = [f for f in ("tokenizer.json", "preprocessor_config.json") if (out_hf / f).exists()]
    p = subprocess.run([sys.executable, "-m", "ctranslate2.converters.transformers", "--model", str(out_hf), "--output_dir",
                        str(tmp), "--quantization", "float16", "--force", "--copy_files", *copy], capture_output=True, text=True)
    if p.returncode != 0:
        print("conversion failed:", p.stderr[-500:])
        return 1
    import shutil

    shutil.rmtree(out_ct2, ignore_errors=True)
    tmp.rename(out_ct2)
    print(f"saved {out_hf} and {out_ct2}; best validation loss {best:.4f} (before: {log['base_val_loss']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
