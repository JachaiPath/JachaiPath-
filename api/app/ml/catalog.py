"""Which model each profile runs, where it comes from and where it lives.

Single source for the adapters, /health and scripts/download_models.py.
Every Hugging Face ID below was checked to exist on 2026-11-19 (see
docs/GAP_REPORT.md). Qwen publishes no GGUF of Qwen3.5, so the llama.cpp
models are unsloth's Q4_K_M quantisations of the same weights.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..config import settings


@dataclass(frozen=True)
class ModelSpec:
    key: str  # folder (or file) under MODELS_DIR
    repo: str  # Hugging Face repo id ("" = not from HF)
    files: tuple[str, ...] = ()  # exact files to fetch; empty = the whole repo snapshot
    required: tuple[str, ...] = ()  # files that must exist after download (relative to the folder)
    approx_gb: float = 0.0
    gated: bool = False
    note: str = ""
    profiles: tuple[str, ...] = field(default=("gpu", "cpu"))


LLM_GPU = ModelSpec("llm/qwen3.5-9b", "unsloth/Qwen3.5-9B-GGUF", ("Qwen3.5-9B-Q4_K_M.gguf", "mmproj-F16.gguf"),
                    ("Qwen3.5-9B-Q4_K_M.gguf", "mmproj-F16.gguf"), 6.6, profiles=("gpu",),
                    note="field extraction + ad-image OCR (vision via mmproj), served by llama.cpp")
LLM_CPU = ModelSpec("llm/qwen3.5-4b", "unsloth/Qwen3.5-4B-GGUF", ("Qwen3.5-4B-Q4_K_M.gguf",),
                    ("Qwen3.5-4B-Q4_K_M.gguf",), 2.7, profiles=("cpu",), note="field extraction, served by llama.cpp")
WHISPER_HF = ModelSpec("whisper-bn-hf", "OmiKhan/bangla-asr-whisper-medium", (), ("model.safetensors", "tokenizer.json"),
                       3.1, note="source weights; converted to CTranslate2 then removable")
WHISPER_CT2 = ModelSpec("whisper-bn-ct2", "", (), ("model.bin", "tokenizer.json", "config.json"), 1.5,
                        note="CTranslate2 float16 conversion of OmiKhan/bangla-asr-whisper-medium (int8 at load on CPU)")
PARLER = ModelSpec("indic-parler-tts", "ai4bharat/indic-parler-tts", (), ("model.safetensors", "config.json"), 3.8,
                   gated=True, profiles=("gpu",), note="gated: accept the terms on Hugging Face and set HF_TOKEN")
PARLER_DESC_TOK = ModelSpec("indic-parler-tts/description_tokenizer", "google/flan-t5-large",
                            ("spiece.model", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json"),
                            ("tokenizer.json",), 0.01, profiles=("gpu",),
                            note="tokenizer files only: indic-parler-tts encodes its voice description with "
                                 "flan-t5-large's tokenizer (its text encoder weights are inside the Parler checkpoint)")
EMBED_GPU =ModelSpec("qwen3-embedding-0.6b", "Qwen/Qwen3-Embedding-0.6B", (), ("model.safetensors", "modules.json"),
                      1.2, profiles=("gpu",))
EMBED_CPU = ModelSpec("multilingual-e5-small", "intfloat/multilingual-e5-small", (),
                      ("model.safetensors", "modules.json"), 0.5, profiles=("cpu",))
EASYOCR = ModelSpec("easyocr", "", (), ("craft_mlt_25k.pth", "bengali.pth"), 0.2, profiles=("cpu",),
                    note="EasyOCR's own detector + Bengali/English recogniser (downloaded by EasyOCR from its release page)")
CLASSIFIER = ModelSpec("classifier", "", (), ("model.joblib", "metrics.json"), 0.01, profiles=("gpu", "cpu", "mock"),
                       note="trained locally: scripts/train_classifier.py on data/labelled/")

ALL = (LLM_GPU, LLM_CPU, WHISPER_HF, WHISPER_CT2, PARLER, PARLER_DESC_TOK, EMBED_GPU, EMBED_CPU, EASYOCR, CLASSIFIER)

# Allow-listed snapshot patterns (skip the 300+ eval yaml files and ONNX/OpenVINO copies).
SNAPSHOT_PATTERNS = ["*.json", "*.safetensors", "*.txt", "*.model", "1_Pooling/*", "README.md", "LICENSE"]


def path(spec: ModelSpec):
    return settings.models_dir / spec.key


def models_root():
    return settings.models_dir


WHISPER_DIALECT_CT2 = ModelSpec("whisper-bn-dialect-ct2", "", (), ("model.bin", "tokenizer.json", "config.json"), 1.5,
                                note="OmiKhan/bangla-asr-whisper-medium fine-tuned on Bangladeshi dialects "
                                     "(scripts/finetune_stt.py); used only with STT_MODEL=dialect")


def stt_spec() -> ModelSpec:
    import os

    return WHISPER_DIALECT_CT2 if os.environ.get("STT_MODEL", "base").strip().lower() == "dialect" else WHISPER_CT2


def for_profile(profile: str) -> list[ModelSpec]:
    return [m for m in ALL if profile in m.profiles and m is not CLASSIFIER]


def llm_label() -> str:
    """Human label of the model llama.cpp serves for this profile (for logs and the evidence record)."""
    if settings.llm_model:
        return settings.llm_model
    spec = LLM_GPU if settings.model_profile == "gpu" else LLM_CPU
    return f"{spec.repo}:{spec.files[0].removesuffix('.gguf')}"
