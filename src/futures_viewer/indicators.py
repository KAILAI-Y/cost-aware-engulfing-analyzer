from __future__ import annotations

from typing import List, Dict


class Helper:
    """Utility functions for moving averages and resampling."""

    @staticmethod
    def calc_ma(data: List[Dict], period: int = 5, field: str = "close") -> None:
        if not data:
            return
        key = f"ma{period}" if field == "close" else f"ma{period}_v"
        window_sum = 0.0
        for idx, item in enumerate(data):
            value = item.get(field, 0) or 0
            window_sum += value
            if idx >= period:
                window_sum -= data[idx - period][field]
            if idx >= period - 1:
                item[key] = round(window_sum / period, 2)

    def calc_ma_series(self, data: List[Dict]) -> None:
        for period in (5, 10, 20, 30, 60):
            self.calc_ma(data, period, "close")
        for period in (5, 10):
            self.calc_ma(data, period, "volume")

    @staticmethod
    def resample_data(data: List[Dict], size: int = 5) -> List[Dict]:
        if size <= 1:
            return list(data)
        result: List[Dict] = []
        bucket: List[Dict] = []
        for item in data:
            bucket.append(item)
            if len(bucket) == size:
                result.append(Helper._merge_bucket(bucket))
                bucket = []
        if bucket:
            result.append(Helper._merge_bucket(bucket))
        return result

    @staticmethod
    def _merge_bucket(bucket: List[Dict]) -> Dict:
        first = bucket[0]
        last = bucket[-1]
        open_price = first.get("open")
        high_price = max(d.get("high") for d in bucket)
        low_price = min(d.get("low") for d in bucket)
        close_price = last.get("close")
        volume = sum(d.get("volume", 0) for d in bucket)
        holdings = bucket[-1].get("holdings")
        return {
            "time": last.get("time"),
            "open": open_price,
            "high": high_price,
            "low": low_price,
            "close": close_price,
            "volume": volume,
            "holdings": holdings,
        }
