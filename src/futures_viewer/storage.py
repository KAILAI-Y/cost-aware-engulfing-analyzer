from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .paths import DATASET_DIR


def safe_data_path(relative_path: str) -> Path:
    """Prevent path traversal outside the designated data directory."""
    if not relative_path:
        raise ValueError("path parameter is required")
    candidate = (DATASET_DIR / relative_path).resolve()
    if not str(candidate).startswith(str(DATASET_DIR.resolve())):
        raise ValueError("invalid path")
    return candidate


def get_file_json(path: Path | str) -> Any:
    path = Path(path)
    if not path.exists():
        return None
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def set_file_json(path: Path | str, data: Any) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
