"""Browser build: the read-only part of app/rules_store.py (same logic)."""
from dataclasses import dataclass
from typing import Any

from .config import settings
from .models import RuleRow


@dataclass
class Snapshot:
    versions: dict[str, int]
    rows: dict[str, list[RuleRow]]

    def by_key(self, table: str) -> dict[str, RuleRow]:
        return {r.row_key: r for r in self.rows.get(table, [])}


def usable_for_ok(row: RuleRow) -> bool:
    return row.verified or (row.demo and settings.demo_mode)


def source_ref(row: RuleRow) -> dict[str, Any]:
    return {"id": f"{row.table_name}:{row.row_key}", "name": {"bn": row.source_name_bn, "en": row.source_name_en},
            "url": row.source_url, "sourceDate": row.source_date, "verified": row.verified, "demo": row.demo,
            "note": row.note}


def rule_ref(row: RuleRow, rule_id: str | None = None) -> dict[str, Any]:
    return {"table": row.table_name, "ruleId": rule_id or row.row_key, "rowVersion": row.version}
