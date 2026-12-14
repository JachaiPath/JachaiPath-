#!/usr/bin/env bash
# Starts the three processes of the JachaiPath Space; if any of them exits, the container exits
# (Hugging Face then restarts the Space).
set -euo pipefail
mkdir -p "$JP_VAR_DIR"

/app/llama-server -m /models/llm/qwen3.5-4b/Qwen3.5-4B-Q4_K_M.gguf --alias qwen3.5-4b-q4_k_m \
  --host 127.0.0.1 --port 8080 -c 4096 -np 1 --jinja -t "${LLM_THREADS:-2}" &

(cd /app/api && exec python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 \
  --proxy-headers --forwarded-allow-ips '*') &

(cd /app/web && PORT=7860 HOSTNAME=0.0.0.0 NODE_ENV=production TRUSTED_PROXY_HOPS=1 exec node serve.mjs) &

wait -n
exit $?
