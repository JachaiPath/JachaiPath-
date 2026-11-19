"""Standalone TTS batch worker. Runs in the TTS virtualenv (parler-tts +
transformers 4.46.1), NOT in the app's Python. No app imports.

stdin:  {"model": dir, "description": str, "device": "cuda"|"cpu",
         "desc_tokenizer": dir (optional), "items": [{"text", "lang", "out"}]}
stdout: one JSON line per item: {"out", "ok", "path", "ms", "error"}
The model is loaded once per batch; the process exits afterwards, which
frees all of its GPU memory.
"""
import json
import os
import sys
import time


def main() -> int:
    job = json.loads(sys.stdin.read())
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")
    import soundfile as sf
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    device = job.get("device", "cuda") if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.float32
    model_dir = job["model"]
    model = ParlerTTSForConditionalGeneration.from_pretrained(model_dir, torch_dtype=dtype).to(device)
    tok = AutoTokenizer.from_pretrained(model_dir)
    desc_dir = job.get("desc_tokenizer") or os.path.join(model_dir, "description_tokenizer")
    desc_tok = AutoTokenizer.from_pretrained(desc_dir)
    desc = desc_tok(job["description"], return_tensors="pt").to(device)
    rate = model.config.sampling_rate
    for it in job["items"]:
        started = time.perf_counter()
        try:
            prompt = tok(it["text"], return_tensors="pt").to(device)
            with torch.inference_mode():
                gen = model.generate(input_ids=desc.input_ids, attention_mask=desc.attention_mask,
                                     prompt_input_ids=prompt.input_ids, prompt_attention_mask=prompt.attention_mask)
            audio = gen.to(torch.float32).cpu().numpy().squeeze()
            path = it["out"] + ".wav"
            sf.write(path, audio, rate, subtype="PCM_16")
            res = {"out": it["out"], "ok": True, "path": path}
        except Exception as exc:  # noqa: BLE001
            res = {"out": it["out"], "ok": False, "error": f"{type(exc).__name__}: {exc}"[:300]}
        res["ms"] = int((time.perf_counter() - started) * 1000)
        print(json.dumps(res), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
