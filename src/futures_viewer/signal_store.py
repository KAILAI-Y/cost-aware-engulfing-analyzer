from __future__ import annotations

from typing import Any, Dict, List, Optional

from .paths import DATASET_DIR
from .storage import get_file_json, set_file_json


class SignalStore:
    def __init__(self, filename: str = "longshort.json") -> None:
        self.path = DATASET_DIR / filename

    def get_signals(self, time: Optional[str] = None) -> List[Dict[str, Any]]:
        rows = get_file_json(self.path) or []
        if time:
            rows = [row for row in rows if row.get("time") <= time]
        return rows

    def save_signals(self, rows: List[Dict[str, Any]]) -> None:
        set_file_json(self.path, rows)
