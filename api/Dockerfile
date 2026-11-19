# JachaiPath API (no model libraries: models run in the worker). Build from the repository root:
#   docker build -f api/Dockerfile -t jachaipath-api .
FROM python:3.12-slim

# Tesseract with Bangla + English for reading offer images
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ben tesseract-ocr-eng \
 && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    JP_DATA_DIR=/app/data JP_VAR_DIR=/var/jachaipath JP_TRUST_PROXY=1

WORKDIR /app/api
COPY api/requirements.txt api/requirements-postgres.txt api/requirements-dev.txt ./
# Install without pip's bytecode step, then compile once with the runtime Python
# (bytecode written during pip install was found corrupted on Docker Desktop).
RUN pip install --no-cache-dir --no-compile -r requirements-postgres.txt pytest && python -m compileall -q /usr/local/lib/python3.12/site-packages > /dev/null

COPY api/app ./app
COPY api/migrations ./migrations
COPY api/alembic.ini ./
COPY api/scripts ./scripts
COPY api/eval ./eval
COPY api/tests ./tests
COPY data /app/data

RUN useradd --system --uid 10001 jachaipath && mkdir -p /var/jachaipath && chown jachaipath /var/jachaipath
USER jachaipath
VOLUME ["/var/jachaipath"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
