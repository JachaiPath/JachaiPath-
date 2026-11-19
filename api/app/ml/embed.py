"""Embedding adapters (near-duplicate offer text for the linked-ads view).

gpu: Qwen/Qwen3-Embedding-0.6B (sentence-transformers, CUDA, float16).
cpu: intfloat/multilingual-e5-small (sentence-transformers, CPU; "query: " prefix
     as its model card asks for symmetric similarity).
mock: hashed character 3-grams into 256 dimensions (no model).
Only redacted text is embedded. Vectors are only compared with vectors from
the same model (the model id is stored next to each vector).
"""
from __future__ import annotations

import hashlib
import math
from pathlib import Path

from . import catalog
from .base import Call, Embedder, log_call, timed
from ..config import settings

MAX_CHARS = 2000


class SentenceTransformerEmbedder(Embedder):
    name = "sentence-transformers"

    def __init__(self, spec: catalog.ModelSpec, device: str, prefix: str = "") -> None:
        super().__init__()
        self.spec, self.device, self.prefix = spec, device, prefix
        self.model_id = spec.repo
        self._model = None

    def _dir(self) -> Path:
        return catalog.path(self.spec)

    def available(self) -> tuple[bool, str]:
        import importlib.util

        if importlib.util.find_spec("sentence_transformers") is None:
            return False, "sentence-transformers not installed (worker image)"
        missing = [f for f in self.spec.required if not (self._dir() / f).exists()]
        return (False, f"{self.spec.repo} not downloaded (run make models)") if missing else (True, "")

    def load(self) -> None:
        with self._lock:
            if self._model is None:
                from sentence_transformers import SentenceTransformer

                kwargs = {}
                if self.device == "cuda":
                    import torch

                    kwargs["model_kwargs"] = {"torch_dtype": torch.float16}
                self._model = SentenceTransformer(str(self._dir()), device=self.device, **kwargs)
                dim = getattr(self._model, "get_embedding_dimension", None) or self._model.get_sentence_embedding_dimension
                self.dims = int(dim() or 0)
            self._loaded = True

    def embed(self, texts: list[str]) -> tuple[list[list[float]], Call]:
        with timed(self.task, self.model_id) as call:
            if not self.available()[0]:
                call.outcome = "unavailable"
                return [], call
            self.load()
            with self._lock:
                vecs = self._model.encode([self.prefix + t[:MAX_CHARS] for t in texts],  # type: ignore[union-attr]
                                          normalize_embeddings=True, batch_size=16, show_progress_bar=False)
            call.outcome = "ok"
            return [[round(float(x), 5) for x in v] for v in vecs], call


class HashingEmbedder(Embedder):
    name = "mock"
    model_id = "mock-hashing-3gram-256"
    dims = 256

    def embed(self, texts: list[str]) -> tuple[list[list[float]], Call]:
        out = []
        for t in texts:
            s = " ".join(t.lower().split())[:MAX_CHARS]
            v = [0.0] * self.dims
            for i in range(max(0, len(s) - 2)):
                h = int.from_bytes(hashlib.md5(s[i:i + 3].encode()).digest()[:4], "little")
                v[h % self.dims] += 1.0 if h & 1 << 31 else -1.0
            n = math.sqrt(sum(x * x for x in v)) or 1.0
            out.append([round(x / n, 5) for x in v])
        return out, log_call(Call(self.task, self.model_id, settings.model_profile, 0, "ok"))


def cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))  # both are unit vectors
