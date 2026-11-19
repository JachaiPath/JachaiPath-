"""Browser build: keyed hash only (same code as app/security.py)."""
import hashlib
import hmac

from .config import settings


def keyed_hash(value: str, length: int = 16) -> str:
    return hmac.new(settings.secret_key.encode(), value.encode(), hashlib.sha256).hexdigest()[:length]
