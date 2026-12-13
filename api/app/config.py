"""Runtime settings, read once from environment variables.

Secrets never live in the repository: JP_SECRET_KEY must be set in
production. In demo mode a random key is generated on first run and kept in
the var/ folder (git-ignored).
"""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = API_DIR.parent


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    return default if raw is None else raw.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    return default if raw is None or not raw.strip() else int(raw)


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    var_dir: Path
    database_url: str
    demo_mode: bool
    secret_key: str
    cookie_secure: bool
    session_hours: int
    otp_required: bool
    retention_days: int
    max_upload_mb: int
    trust_proxy: bool
    rate_checks_per_device_hour: int
    rate_checks_per_ip_hour: int
    rate_appeals_per_ip_hour: int
    rate_login_per_ip_15min: int
    cors_origins: list[str] = field(default_factory=list)
    llm_url: str | None = None
    llm_model: str | None = None
    tesseract_cmd: str | None = None
    smtp_host: str | None = None
    smtp_from: str = "no-reply@jachaipath.test"
    # ---- model layer (app/ml). See .env.example for every variable.
    # Demo mode also creates the four demo staff accounts whose passwords are in the README.
    # Off by default on HTTPS deployments (JP_COOKIE_SECURE=1), see _demo_staff().
    demo_staff: bool = True
    model_profile: str = "cpu"  # gpu | cpu | mock
    models_dir: Path = ROOT_DIR / "models"
    llm_hosted: bool = False  # True if LLM_URL is a hosted (non-local) service: images are then never sent to it
    llm_timeout_s: int = 90
    tts_python: str | None = None
    tts_voice: str = ""
    worker_mode: str = "inline"  # inline (thread pool in the API) | external (separate worker service)
    classifier_min_precision: float = 0.9
    classifier_min_test: int = 50
    cluster_embed_min: float = 0.92
    cluster_ngram_min: float = 0.6

    @property
    def audio_dir(self) -> Path:
        return self.var_dir / "audio"

    @property
    def uploads_dir(self) -> Path:
        return self.var_dir / "uploads"

    @property
    def tmp_dir(self) -> Path:
        return self.var_dir / "tmp"

    @property
    def outbox_dir(self) -> Path:
        return self.var_dir / "outbox"

    @property
    def keys_dir(self) -> Path:
        return self.var_dir / "keys"


def _secret(var_dir: Path, demo: bool) -> str:
    env = os.environ.get("JP_SECRET_KEY")
    if env:
        return env
    if not demo:
        raise RuntimeError("JP_SECRET_KEY must be set when JP_DEMO_MODE is off")
    path = var_dir / "secret.key"
    if path.exists():
        return path.read_text().strip()
    path.parent.mkdir(parents=True, exist_ok=True)
    key = secrets.token_urlsafe(48)
    path.write_text(key)
    return key


def _demo_staff(demo: bool) -> bool:
    """The demo staff passwords are published, so they must never reach a public deployment."""
    secure = _bool("JP_COOKIE_SECURE", False)
    wanted = _bool("JP_DEMO_STAFF", demo and not secure)
    if wanted and secure and not _bool("JP_ALLOW_PUBLISHED_DEMO_STAFF", False):
        raise RuntimeError("JP_DEMO_STAFF=1 with JP_COOKIE_SECURE=1 would put the published demo staff passwords "
                           "on a public site. Use JP_DEMO_STAFF=0, or set JP_ALLOW_PUBLISHED_DEMO_STAFF=1 "
                           "for a private rehearsal.")
    return demo and wanted


PROFILES = ("gpu", "cpu", "mock")


def _profile() -> str:
    raw = os.environ.get("MODEL_PROFILE", "cpu").strip().lower()
    if raw not in PROFILES:
        raise RuntimeError(f"MODEL_PROFILE must be one of {', '.join(PROFILES)} (got {raw!r})")
    return raw


def load_settings() -> Settings:
    var_dir = Path(os.environ.get("JP_VAR_DIR", API_DIR / "var"))
    var_dir.mkdir(parents=True, exist_ok=True)
    demo = _bool("JP_DEMO_MODE", True)
    s = Settings(
        data_dir=Path(os.environ.get("JP_DATA_DIR", ROOT_DIR / "data")),
        var_dir=var_dir,
        database_url=os.environ.get("DATABASE_URL", f"sqlite:///{(var_dir / 'jachaipath.db').as_posix()}"),
        demo_mode=demo,
        secret_key=_secret(var_dir, demo),
        cookie_secure=_bool("JP_COOKIE_SECURE", False),
        session_hours=_int("JP_SESSION_HOURS", 12),
        otp_required=_bool("JP_OTP_REQUIRED", False),
        retention_days=_int("JP_RETENTION_DAYS", 30),
        max_upload_mb=_int("JP_MAX_UPLOAD_MB", 8),
        # Only behind the web server (web/serve.mjs), which sets X-Forwarded-For itself. The API
        # images turn it on; a directly exposed API must leave it off, or clients pick their own address.
        trust_proxy=_bool("JP_TRUST_PROXY", False),
        rate_checks_per_device_hour=_int("JP_RATE_CHECKS_DEVICE", 30),
        rate_checks_per_ip_hour=_int("JP_RATE_CHECKS_IP", 120),
        rate_appeals_per_ip_hour=_int("JP_RATE_APPEALS_IP", 10),
        rate_login_per_ip_15min=_int("JP_RATE_LOGIN_IP", 10),
        cors_origins=[o for o in os.environ.get("JP_CORS_ORIGINS", "").split(",") if o],
        llm_url=os.environ.get("LLM_URL") or os.environ.get("JP_LLM_URL") or None,
        llm_model=os.environ.get("LLM_MODEL") or os.environ.get("JP_LLM_MODEL") or None,
        tesseract_cmd=os.environ.get("JP_TESSERACT_CMD") or None,
        smtp_host=os.environ.get("JP_SMTP_HOST") or None,
        smtp_from=os.environ.get("JP_SMTP_FROM", "no-reply@jachaipath.test"),
        demo_staff=_demo_staff(demo),
        model_profile=_profile(),
        models_dir=Path(os.environ.get("MODELS_DIR") or ROOT_DIR / "models"),
        llm_hosted=_bool("LLM_HOSTED", False),
        llm_timeout_s=_int("LLM_TIMEOUT_S", 90),
        tts_python=os.environ.get("TTS_PYTHON") or None,
        tts_voice=os.environ.get("TTS_VOICE", ""),
        worker_mode=os.environ.get("JP_WORKER_MODE", "inline").strip().lower(),
        classifier_min_precision=float(os.environ.get("CLASSIFIER_MIN_PRECISION", "0.9")),
        classifier_min_test=_int("CLASSIFIER_MIN_TEST", 50),
        cluster_embed_min=float(os.environ.get("CLUSTER_EMBED_MIN", "0.92")),
        cluster_ngram_min=float(os.environ.get("CLUSTER_NGRAM_MIN", "0.6")),
    )
    for d in (s.uploads_dir, s.tmp_dir, s.outbox_dir, s.keys_dir, s.audio_dir):
        d.mkdir(parents=True, exist_ok=True)
    return s


settings = load_settings()
