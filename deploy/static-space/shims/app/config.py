"""Browser build: the few settings the rules code reads. No server, no database."""
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class _Settings:
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("JP_STATIC_DATA", "/jp/data")))
    demo_mode: bool = True
    secret_key: str = field(default_factory=lambda: secrets.token_hex(32))  # per page load: phone hashes never leave it


settings = _Settings()
