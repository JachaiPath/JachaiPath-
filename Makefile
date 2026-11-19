# JachaiPath. Needs Docker (Compose v2) and GNU make; Python 3 on the host for setup/demo.
#   make setup && make models && make up      then open http://localhost:3000
# The profile comes from MODEL_PROFILE in .env (gpu | cpu | mock); override per call: make up MODEL_PROFILE=mock
SHELL := /bin/sh
ENV_PROFILE := $(shell sed -n 's/^MODEL_PROFILE=//p' .env 2>/dev/null | tr -d '\r')
MODEL_PROFILE ?= $(if $(ENV_PROFILE),$(ENV_PROFILE),cpu)
export MODEL_PROFILE  # compose reads it too, so `make up MODEL_PROFILE=x` overrides .env everywhere
PY ?= $(shell python -c "print(1)" >/dev/null 2>&1 && echo python || echo python3)
FILES := -f docker-compose.yml $(if $(filter gpu,$(MODEL_PROFILE)),-f docker-compose.gpu.yml) $(if $(filter mock,$(MODEL_PROFILE)),-f docker-compose.mock.yml)
COMPOSE := docker compose -p jachaipath $(FILES)
WEB := http://localhost:3000

.PHONY: help setup models up down restart logs ps test test-local eval seed demo train tts-cache

help:
	@echo "make setup      create .env (secrets generated), build images  [profile: $(MODEL_PROFILE)]"
	@echo "make models     download + check the models for the profile into MODELS_DIR"
	@echo "make up         start everything and wait until it is ready ($(WEB))"
	@echo "make test       API tests (mock profile) inside the API image"
	@echo "make eval       evaluation on data/eval -> docs/EVALUATION.md"
	@echo "make seed       seed an empty database (rules, demo data)"
	@echo "make demo       send a sample offer image through the stack, time it, save the audio"
	@echo "make train      train the wording classifier from data/labelled"
	@echo "make tts-cache  synthesise every fixed sentence (gpu profile)"
	@echo "make down | logs | ps"

setup:
	@$(PY) scripts/setup_env.py
	$(COMPOSE) build

models:
	@if [ "$(MODEL_PROFILE)" = "mock" ]; then echo "mock profile: no models needed"; exit 0; fi; \
	  $(COMPOSE) build worker && \
	  HF_TOKEN="$$(sed -n 's/^HF_TOKEN=//p' .env 2>/dev/null | tr -d '\r')" \
	  $(COMPOSE) run --rm --no-deps -e HF_TOKEN worker python scripts/download_models.py --profile $(MODEL_PROFILE)

up:
	$(COMPOSE) up -d --build
	@printf "waiting for $(WEB) "; for i in $$(seq 1 150); do \
	  if curl -fsS $(WEB)/api/ready >/dev/null 2>&1; then echo " ready"; break; fi; printf "."; sleep 2; done
	@curl -fsS $(WEB)/api/ready >/dev/null || { echo "Stack did not become ready"; exit 1; }
	@$(PY) scripts/demo_check.py --url $(WEB)/api --health-only
	@echo "open $(WEB)"

down:
	$(COMPOSE) down

restart: down up

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

test:
	$(COMPOSE) build api
	$(COMPOSE) run --rm --no-deps -e MODEL_PROFILE=mock -e JP_WORKER_MODE=inline api python -m pytest -q -p no:cacheprovider tests

test-local:
	cd api && (.venv/Scripts/python -m pytest -q tests || .venv/bin/python -m pytest -q tests)

eval:
	$(COMPOSE) run --rm -v "$(CURDIR)/docs:/app/docs" -v "$(CURDIR)/data/eval:/app/data/eval:ro" worker python eval/run_eval.py

STT_EVAL_DIR ?= D:/jachaipath-data/fleurs/data/bn_in
eval-stt:
	$(COMPOSE) run --rm --no-deps -v "$(CURDIR)/docs:/app/docs" -v "$(STT_EVAL_DIR):/data/stt:ro" worker python eval/stt_eval.py --limit 200

OCR_EVAL_DIR ?= D:/jachaipath-data/bn-ocr
eval-ocr:
	$(COMPOSE) run --rm -v "$(CURDIR)/docs:/app/docs" -v "$(OCR_EVAL_DIR):/data/ocr:ro" worker python eval/ocr_eval.py --limit 100

DIALECT_DIR ?= D:/jachaipath-data/dialects
finetune-stt:
	$(COMPOSE) run --rm --no-deps -v "$(DIALECT_DIR):/data/dialects:ro" worker python scripts/finetune_stt.py

seed:
	$(COMPOSE) exec api python -m app.seed

demo:
	$(PY) scripts/demo_check.py --url $(WEB)/api

train:
	$(COMPOSE) run --rm --no-deps -v "$(CURDIR)/data/labelled:/app/data/labelled:ro" worker python scripts/train_classifier.py

tts-cache:
	$(COMPOSE) run --rm worker python scripts/build_tts_cache.py --langs bn,en
