from __future__ import annotations

from typing import Any, Dict, List, Optional

from .indicators import Helper
from .paths import DATASET_DIR
from .storage import get_file_json


class HQ(Helper):
    def __init__(self) -> None:
        super().__init__()
        self.m1: Dict[str, Dict[str, Any]] = {}
        self.inited = False

    def init(self) -> None:
        if self.inited:
            return
        path = DATASET_DIR / "mgcj6_m1.json"
        mdata = get_file_json(path)
        if not mdata:
            raise FileNotFoundError(f"missing data file: {path}")
        self.calc_ma_series(mdata["data"])
        self.m1[mdata["code"]] = mdata
        self.inited = True

    def get_contracts(self, time: Optional[str] = None) -> List[Dict[str, Any]]:
        self.init()
        contracts = []
        for code, payload in self.m1.items():
            data = self._filter_by_time(payload["data"], time)
            if not data:
                continue
            last = data[-1]
            contracts.append(
                {
                    "code": code,
                    "name": payload.get("name", code),
                    "lastTime": last["time"],
                    "lastClose": last.get("close"),
                }
            )
        return contracts

    def get_stock(self, code: Optional[str], time: Optional[str], typ: Optional[str]) -> Optional[Dict[str, Any]]:
        self.init()
        if not code or code not in self.m1:
            return None
        if not typ:
            typ = "m1"
        if typ == "day":
            return {"code": code, "time": time, "type": "day", "data": []}
        if typ == "min":
            return {"code": code, "time": time, "type": "min", "data": []}
        if typ == "m1":
            return self._get_m1(code, time)
        if typ == "m5":
            return self._get_resampled(code, time, 5, "m5")
        if typ == "m15":
            return self._get_resampled(code, time, 15, "m15")
        if typ == "m30":
            return self._get_resampled(code, time, 30, "m30")
        if typ == "m60":
            return self._get_resampled(code, time, 60, "m60")
        return None

    def _get_m1(self, code: str, time: Optional[str]) -> Dict[str, Any]:
        payload = self.m1[code]
        data = self._filter_by_time(payload["data"], time)
        return {**payload, "data": data, "type": "m1", "time": time}

    def _get_resampled(self, code: str, time: Optional[str], size: int, label: str) -> Dict[str, Any]:
        payload = self.m1[code]
        data = self._filter_by_time(payload["data"], time)
        data = self.resample_data(data, size)
        self.calc_ma_series(data)
        return {"code": code, "time": time, "type": label, "data": data}

    @staticmethod
    def _filter_by_time(data: List[Dict[str, Any]], time: Optional[str]) -> List[Dict[str, Any]]:
        if not time:
            return list(data)
        return [item for item in data if item["time"] <= time]
