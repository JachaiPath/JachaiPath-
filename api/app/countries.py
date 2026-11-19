"""Country configuration: one folder per country under data/countries/<CODE>/.

Adding a country = adding a folder with country.json. No code change.
Cost ceilings and exchange rates from these files are loaded into the
versioned rule tables on first start, where the Data Admin maintains them.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache

from .config import settings
from .pipeline.text import nfc


@dataclass(frozen=True)
class Country:
    code: str
    name: dict[str, str]
    aliases: tuple[str, ...]
    currency: str
    currency_words: tuple[str, ...]
    raw: dict


@lru_cache(maxsize=1)
def all_countries() -> dict[str, Country]:
    out: dict[str, Country] = {}
    for path in sorted((settings.data_dir / "countries").glob("*/country.json")):
        d = json.loads(path.read_text(encoding="utf-8"))
        out[d["code"]] = Country(
            code=d["code"], name=d["name"], aliases=tuple(nfc(a).lower() for a in d["aliases"]),
            currency=d["currency"], currency_words=tuple(nfc(w).lower() for w in d["currency_words"]), raw=d,
        )
    return out
