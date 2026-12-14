# JachaiPath as one Hugging Face Docker Space (free CPU hardware, cpu model profile).
# The Space repo root is this project, with this file copied to /Dockerfile by scripts/deploy_hf.py.
#
# One container runs three processes (start.sh):
#   llama.cpp server (Qwen3.5-4B Q4_K_M, field extraction)  127.0.0.1:8080
#   FastAPI + inline jobs (Tesseract, EasyOCR, Whisper, e5)  127.0.0.1:8000
#   Next.js web app (public)                                0.0.0.0:7860
# SQLite in /tmp: data is demo-only and resets when the Space restarts.
#
# Base: the official llama.cpp CPU server image (its binary needs Ubuntu 26.04's glibc);
# Python 3.12 comes from uv, Node from the official image.

# ---------------------------------------------------------------- web build
FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
COPY api/app ../api/app
COPY data ../data
ENV API_INTERNAL_URL=http://127.0.0.1:8000 NEXT_PUBLIC_DEMO_MODE=true NEXT_PUBLIC_DEMO_STAFF=false \
    FRAME_ANCESTORS="'self' https://huggingface.co" NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---------------------------------------------------------------- runtime
FROM ghcr.io/ggml-org/llama.cpp:server-b12464
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ben tesseract-ocr-eng \
      libgl1 libglib2.0-0t64 ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=ghcr.io/astral-sh/uv:0.9.5 /uv /usr/local/bin/uv

ENV UV_PYTHON_INSTALL_DIR=/opt/python UV_NO_CACHE=1 VIRTUAL_ENV=/opt/venv PATH=/opt/venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN uv venv --python 3.12 /opt/venv
WORKDIR /app/api
COPY api/requirements.txt api/requirements-ml.txt ./
RUN uv pip install --index-url https://download.pytorch.org/whl/cpu "torch>=2.7" torchvision \
 && uv pip install -r requirements.txt -r requirements-ml.txt "easyocr>=1.7.2" opencv-python-headless

COPY api/app ./app
COPY api/migrations ./migrations
COPY api/alembic.ini ./
COPY api/scripts ./scripts
COPY data /app/data

# Models for the cpu profile, fetched at build time (all Apache-2.0 / MIT; none gated).
# Whisper is converted to CTranslate2, then the source weights are removed to keep the image smaller.
ENV MODELS_DIR=/models JP_DATA_DIR=/app/data HF_HOME=/tmp/hf HOME=/tmp
RUN MODEL_PROFILE=cpu JP_VAR_DIR=/tmp/build-var python scripts/download_models.py --profile cpu \
 && rm -rf /models/whisper-bn-hf /tmp/hf /tmp/build-var \
 && test -f /models/whisper-bn-ct2/model.bin && test -f /models/llm/qwen3.5-4b/Qwen3.5-4B-Q4_K_M.gguf

COPY --from=web /src/web/.next/standalone /app/web
COPY --from=web /src/web/.next/static /app/web/.next/static
COPY --from=web /src/web/public /app/web/public
COPY web/serve.mjs /app/web/serve.mjs
COPY deploy/huggingface/start.sh /app/start.sh
RUN chmod 755 /app/start.sh && python -m compileall -q /app/api/app

ENV MODEL_PROFILE=cpu JP_WORKER_MODE=inline JP_PRELOAD=1 JP_DEMO_MODE=1 JP_DEMO_STAFF=0 \
    JP_VAR_DIR=/tmp/jachaipath JP_TRUST_PROXY=1 JP_COOKIE_SECURE=1 \
    LLM_URL=http://127.0.0.1:8080 LLM_TIMEOUT_S=120 LLM_THREADS=2 STT_MODEL=base \
    JP_RATE_CHECKS_DEVICE=20 JP_RATE_CHECKS_IP=60
USER 1000
EXPOSE 7860
ENTRYPOINT []
CMD ["/app/start.sh"]
