# Deployment guide

## What runs
| Service | Image | Port | State |
|---|---|---|---|
| `web` | `web/Dockerfile` (Next.js standalone, Node 22) | 3000 (public) | stateless |
| `api` | `api/Dockerfile` (Python 3.12, FastAPI, Tesseract `ben`+`eng`) | 8000 (internal only) | `/var/jachaipath`: kept images, outbox, issuer key, local secret |
| `worker` | API image in mock mode, model worker in CPU/GPU modes | internal | shares `api-var` with the API |
| `llm` | llama.cpp in CPU/GPU modes | 8080 (internal only) | reads the model directory |
| `db` | `postgres:16-alpine` | 5432 (internal only) | `db-data` volume |

The browser only talks to `web`. `web` proxies `/api/*` to `api` (set at build time with `API_INTERNAL_URL`), so cookies stay first-party.

## Local event demo on Windows

Run these PowerShell commands from the repository root with Docker Desktop running. Use a fresh checkout or select a unique Compose project name and a free web port when running a second demo. This example defaults to port 3000. The first command generates missing secrets and preserves existing settings.

```powershell
python scripts/setup_env.py
docker compose -f docker-compose.yml -f docker-compose.mock.yml up --build -d --wait
curl.exe -fsS http://localhost:3000/api/ready
```

Open [/bn](http://localhost:3000/bn) or [/en](http://localhost:3000/en). Choose the Malaysia sample, grant consent, open its evidence, prepare a complaint, file an appeal, then delete the result from the submitting browser. The mock profile uses deterministic model fixtures. The API, database, worker and browser flows still run locally.

## CPU and GPU profiles

Use the matching profile and model directory in `.env`. Prepare the models using the project’s [model setup instructions](../README.md) before starting the worker. CPU uses `docker compose up --build -d`. GPU uses `docker compose -f docker-compose.yml -f docker-compose.gpu.yml up --build -d` on a supported NVIDIA Docker host. Check `/api/ready` and inspect `/api/health` for optional model availability.

## Hugging Face Spaces (public demo)
Log in once with `hf auth login`, commit your changes (the script refuses a dirty tree), then run with a Python that has `huggingface_hub` (the API venv does):

```powershell
api\.venv\Scripts\python scripts\deploy_hf.py --static   # free: rules run in the browser (Pyodide + tesseract.js)
api\.venv\Scripts\python scripts\deploy_hf.py            # full app, one Docker container (cpu profile)
```

- **Static Space:** free and fast. It has no server models, no staff area and no saved results, so "Could not verify" appears more often.
- **Docker Space:** the full app (llama.cpp, FastAPI and Next.js in one container, SQLite in `/tmp`, which resets on restart). The Docker build downloads the cpu-profile models and takes a long time. On this account, Docker Spaces need Hugging Face PRO or paid hardware.

## A low-cost cloud host
Any small VM with Docker works: 2 vCPU and 4 GB RAM are enough for the API with OCR (an estimate, not load-tested).
1. Create the VM in a region that meets data-location requirements. Bangladesh law on where data may be stored is [VERIFY], so get legal advice before storing real data abroad.
2. Install Docker. Copy the repository and `.env`.
3. Put a TLS reverse proxy in front of port 3000 (e.g. Caddy: `jachaipath.example.org { reverse_proxy localhost:3000 }`), then set `JP_COOKIE_SECURE=1`.
4. `docker compose up --build -d`.
5. Point DNS at the VM. [FILL IN] the domain and hosting choice.

## Configuration
See `.env.example`. Important settings:
- **`JP_DEMO_MODE=0`:** for real use. It removes the fictional agencies, demo staff accounts and generated history (on an empty database), and makes `JP_SECRET_KEY` mandatory.
- **`NEXT_PUBLIC_DEMO_MODE=false`:** hides the "demo data" strip. This is a build arg, so rebuild `web` after changing it.
- **First staff account (when demo mode is off):** create it in a shell inside the API container:
  ```bash
  docker compose exec api python -c "from app.db import SessionLocal; from app.models import User; from app.security import hash_password; db=SessionLocal(); db.add(User(email='you@org', display_name='Admin', role='super_admin', password_hash=hash_password('…'))); db.commit()"
  ```

## Health, logs, monitoring
- **Health:** `GET /health` on the API (DB, OCR and LLM status) and `GET /bn` on the web container. Docker health checks use both.
- **Logs:** `docker compose logs -f api web`. Ship them to your log service. Alert on 5xx rates and on bursts of `access.denied` in the audit log.
- **Audit integrity:** Admin, then Audit log, shows whether the hash chain is intact (or call `GET /v1/admin/audit/verify`).

## Backups and restore (tested commands)
```bash
# backup
docker compose exec -T db pg_dump -U jachaipath -Fc jachaipath > backup-$(date +%F).dump
docker run --rm -v jachaipath_api-var:/v -v "$PWD":/b alpine tar czf /b/api-var-$(date +%F).tgz -C /v .
# restore (tested 2026-11-16 into a scratch database: 980 checks and 43 rule rows came back)
docker compose exec -T db createdb -U jachaipath restore_test
docker compose exec -T db pg_restore -U jachaipath -d restore_test --no-owner < backup-YYYY-MM-DD.dump
# for a real restore: stop api, then restore into jachaipath with --clean --no-owner, then start api
```
Back up `api-var` too: it holds the credential issuer key, without which issued credentials can't be verified.

## Rollback
1. Tag images per release: `docker compose build && docker tag jachaipath-api jachaipath-api:<release>`. Do the same for web.
2. To roll back, point `docker-compose.yml` at the previous tags, then `docker compose up -d`.
3. The API applies Alembic migrations at startup. Migration 0003 adds the nullable deletion-token hash so historical checks remain readable.
4. Take a database and API-volume snapshot before a release, including signing keys. Verify restoration in an isolated database before rolling back migrated production data.

## Evaluation inside the container (includes real OCR)
```bash
docker compose exec -e JP_EVAL_OUT=/var/jachaipath/eval api python -m eval.run_eval
docker compose cp api:/var/jachaipath/eval/EVALUATION.md docs/EVALUATION.md
```
