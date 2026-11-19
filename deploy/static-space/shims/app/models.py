"""Browser build: a rule row without a database (same fields the rules code reads)."""
from dataclasses import dataclass
from typing import Any


@dataclass
class RuleRow:
    table_name: str
    row_key: str
    data: Any
    source_name_bn: str
    source_name_en: str
    source_url: str | None
    source_date: str
    verified: bool
    demo: bool
    note: str | None = None
    entered_by: str = "seed"
    version: int = 1
    active: bool = True
    is_current: bool = True
