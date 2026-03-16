from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Tuple


BOUNDARY_TIMES = ["17:00", "18:00", "02:30", "06:00", "09:00", "15:00"]


def detect_bearish_engulfing(
    bars: List[Dict],
    code: str | None = None,
    *,
    lookback: int = 20,
    body_ratio: float = 1.05,
    volume_window: int = 10,
    target_horizon: int = 5,
    boundary_buffer: int = 5,
    take_profit: float | None = None,
    atr_enabled: bool = False,
    atr_period: int = 14,
    atr_multiplier: float = 2.0,
    cost_bps: float = 0.0,
) -> Tuple[List[Dict], Dict[str, float]]:
    """Return bearish engulfing signals plus summary stats."""

    def _minutes_of_day(ts: str) -> int:
        dt = datetime.strptime(ts, "%Y-%m-%d %H:%M")
        return dt.hour * 60 + dt.minute

    boundary_minutes = [int(t.split(":")[0]) * 60 + int(t.split(":")[1]) for t in BOUNDARY_TIMES]

    def is_allowed_time(ts: str) -> bool:
        if boundary_buffer <= 0:
            return True
        minute = _minutes_of_day(ts)
        for boundary in boundary_minutes:
            diff = abs(minute - boundary)
            diff = min(diff, 1440 - diff)
            if diff <= boundary_buffer:
                return False
        return True

    signals: List[Dict] = []
    if not bars or len(bars) < 2:
        return signals, {"count": 0, "winRate": 0.0, "avgPnL": 0.0}

    def build_atr(period: int) -> List[float | None]:
        atr_values: List[float | None] = [None] * len(bars)
        if period <= 0:
            return atr_values
        tr_values: List[float] = []
        for idx, bar in enumerate(bars):
            high = bar.get("high")
            low = bar.get("low")
            if high is None or low is None:
                tr = 0.0
            elif idx == 0:
                tr = float(high - low)
            else:
                prev_close = bars[idx - 1].get("close")
                if prev_close is None:
                    tr = float(high - low)
                else:
                    tr = float(max(high - low, abs(high - prev_close), abs(low - prev_close)))
            tr_values.append(tr)
            if idx >= period - 1:
                window = tr_values[idx - period + 1 : idx + 1]
                atr_values[idx] = sum(window) / period
        return atr_values

    atr_values = build_atr(atr_period) if atr_enabled else [None] * len(bars)

    def avg_volume(idx: int) -> float:
        start = max(0, idx - volume_window + 1)
        window = bars[start : idx + 1]
        volumes = [item.get("volume", 0) or 0 for item in window]
        return (sum(volumes) / len(volumes)) if window else 1.0

    pnls: List[float] = []
    net_pnls: List[float] = []
    gains: List[float] = []
    losses: List[float] = []
    net_gains: List[float] = []
    net_losses: List[float] = []
    wins = 0
    net_wins = 0
    last_exit_index = -1

    for i in range(1, len(bars)):
        # Enforce one active position at a time.
        if i <= last_exit_index:
            continue
        prev = bars[i - 1]
        curr = bars[i]
        if not (prev.get("time") and curr.get("time")):
            continue
        if not (is_allowed_time(prev["time"]) and is_allowed_time(curr["time"])):
            continue
        open1, close1 = prev.get("open"), prev.get("close")
        open2, close2 = curr.get("open"), curr.get("close")
        if None in (open1, close1, open2, close2):
            continue
        if not (close1 > open1 and close2 < open2):
            continue
        if not (open2 >= close1 and close2 <= open1):
            continue

        body1 = abs(close1 - open1)
        body2 = abs(close2 - open2)
        if body1 == 0 or body2 < body_ratio * body1:
            continue
        if atr_enabled and atr_multiplier > 0:
            atr_prev = atr_values[i - 1]
            bull_body = close1 - open1
            if atr_prev is None or bull_body < atr_multiplier * atr_prev:
                continue

        trend_score = None
        if i - 1 - lookback >= 0:
            trend_score = prev["close"] - bars[i - 1 - lookback]["close"]

        volume_avg = avg_volume(i - 1)
        volume_ratio = ((curr.get("volume", 0) or 0) / volume_avg) if volume_avg else 0.0

        next_index = min(len(bars) - 1, i + target_horizon)
        exit_index = next_index
        next_close = bars[next_index].get("close")
        exit_time = bars[next_index].get("time") if next_close is not None else None
        take_profit_hit = False
        entry_price = close2
        if take_profit and take_profit > 0 and entry_price is not None:
            for j in range(i + 1, next_index + 1):
                candidate = bars[j].get("close")
                if candidate is None:
                    continue
                if candidate <= entry_price - take_profit:
                    next_close = candidate
                    exit_time = bars[j].get("time")
                    exit_index = j
                    take_profit_hit = True
                    break
        pnl = 0.0
        win = False
        if entry_price is not None and next_close is not None:
            pnl = (next_close - entry_price) / entry_price
            win = pnl < 0  # 看跌信号希望后续下跌
            pnls.append(pnl)
            if win:
                wins += 1
                gains.append(pnl)
            else:
                losses.append(pnl)
        total_cost_ratio = max(0.0, cost_bps) / 10000.0
        # pnl is in long-return sign convention; trading cost should reduce edge for both directions.
        net_pnl = pnl + total_cost_ratio
        net_win = net_pnl < 0
        net_pnls.append(net_pnl)
        if net_win:
            net_wins += 1
            net_gains.append(net_pnl)
        else:
            net_losses.append(net_pnl)

        signals.append(
            {
                "code": curr.get("code") or code,
                "time": curr.get("time"),
                "type": "engulfing_bear",
                "price": entry_price,
                "bodyRatio": round(body2 / body1, 2) if body1 else None,
                "volumeRatio": round(volume_ratio, 2),
                "trendScore": trend_score,
                "nextClose": next_close,
                "pnl": round(pnl, 6),
                "netPnl": round(net_pnl, 6),
                "win": win,
                "netWin": net_win,
                "exitTime": exit_time,
                "takeProfitHit": take_profit_hit,
            }
        )
        # Only allow a new entry after this trade has exited.
        last_exit_index = exit_index

    count = len(signals)
    avg_pnl = (sum(pnls) / len(pnls)) if pnls else 0.0
    win_rate = (wins / len(pnls)) if pnls else 0.0
    avg_gain = (sum(gains) / len(gains)) if gains else 0.0
    avg_loss = (sum(losses) / len(losses)) if losses else 0.0
    net_avg_pnl = (sum(net_pnls) / len(net_pnls)) if net_pnls else 0.0
    net_avg_gain = (sum(net_gains) / len(net_gains)) if net_gains else 0.0
    net_avg_loss = (sum(net_losses) / len(net_losses)) if net_losses else 0.0
    net_win_rate = (net_wins / len(net_pnls)) if net_pnls else 0.0
    stats = {
        "count": count,
        "winRate": round(win_rate, 3),
        "avgPnL": round(avg_pnl, 8),
        "avgGain": round(avg_gain, 8),
        "avgLoss": round(avg_loss, 8),
        "netAvgPnL": round(net_avg_pnl, 8),
        "netAvgGain": round(net_avg_gain, 8),
        "netAvgLoss": round(net_avg_loss, 8),
        "netWinRate": round(net_win_rate, 3),
        "netWinCount": net_wins,
        "netLossCount": len(net_pnls) - net_wins,
        "costBps": round(max(0.0, cost_bps), 3),
        "winCount": wins,
        "lossCount": len(pnls) - wins,
        "takeProfit": take_profit,
    }
    return signals, stats
