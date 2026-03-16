#!/usr/bin/env python3
from __future__ import annotations

import argparse
import csv
import itertools
import json
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Dict, Iterable, List


def parse_list(raw: str, cast):
    return [cast(x.strip()) for x in raw.split(",") if x.strip()]


def fetch_signals(base_url: str, params: Dict[str, str]) -> Dict:
    query = urllib.parse.urlencode(params)
    url = f"{base_url.rstrip('/')}/api/signals?{query}"
    with urllib.request.urlopen(url, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    return payload.get("data") or {}


def build_param_grid(args) -> Iterable[Dict[str, str]]:
    keys = [
        "horizon",
        "body_ratio",
        "lookback",
        "volume_window",
        "boundary_buffer",
        "take_profit",
        "atr_enabled",
        "atr_period",
        "atr_multiplier",
        "cost_bps",
    ]
    values = [
        parse_list(args.horizon, int),
        parse_list(args.body_ratio, float),
        parse_list(args.lookback, int),
        parse_list(args.volume_window, int),
        parse_list(args.boundary_buffer, int),
        parse_list(args.take_profit, float),
        parse_list(args.atr_enabled, int),
        parse_list(args.atr_period, int),
        parse_list(args.atr_multiplier, float),
        parse_list(args.cost_bps, float),
    ]
    for combo in itertools.product(*values):
        row = dict(zip(keys, combo))
        yield {k: str(v) for k, v in row.items()}


def main():
    parser = argparse.ArgumentParser(description="Grid-search signal params via /api/signals")
    parser.add_argument("--base-url", default="http://localhost:5000")
    parser.add_argument("--code", default="MGCJ6")
    parser.add_argument("--type", default="m1")
    parser.add_argument("--time", default="2026-03-09 18:30")
    parser.add_argument("--min-count", type=int, default=80)
    parser.add_argument("--min-winrate", type=float, default=0.60)
    parser.add_argument("--top", type=int, default=10)
    parser.add_argument("--out-dir", default="outputs")

    # Keep default grid small first; expand when needed.
    parser.add_argument("--horizon", default="8,10,12,15")
    parser.add_argument("--body-ratio", default="1.1,1.3,1.5")
    parser.add_argument("--lookback", default="10,20,30")
    parser.add_argument("--volume-window", default="8,12,20")
    parser.add_argument("--boundary-buffer", default="0,3,5")
    parser.add_argument("--take-profit", default="0,2,3,4")
    parser.add_argument("--atr-enabled", default="0,1")
    parser.add_argument("--atr-period", default="10,14")
    parser.add_argument("--atr-multiplier", default="1.0,1.5,2.0")
    parser.add_argument("--cost-bps", default="0,2,5,8")

    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    all_csv = out_dir / f"grid_results_{stamp}.csv"
    top_csv = out_dir / f"grid_top_{stamp}.csv"

    rows: List[Dict] = []
    total = 0
    for p in build_param_grid(args):
        total += 1
        query = {
            "code": args.code,
            "type": args.type,
            "time": args.time,
            **p,
        }
        try:
            data = fetch_signals(args.base_url, query)
            stats = data.get("stats") or {}
        except Exception as exc:
            stats = {"error": str(exc)}

        count = int(stats.get("count") or 0)
        win_rate = float(stats.get("winRate") or 0.0)
        # Convert to short-direction edge (positive = better for short).
        avg_pnl_short = -float(stats.get("avgPnL") or 0.0)
        avg_gain_short = -float(stats.get("avgGain") or 0.0)
        avg_loss_short = -float(stats.get("avgLoss") or 0.0)
        net_avg_pnl_short = -float(stats.get("netAvgPnL") or stats.get("avgPnL") or 0.0)
        net_avg_gain_short = -float(stats.get("netAvgGain") or stats.get("avgGain") or 0.0)
        net_avg_loss_short = -float(stats.get("netAvgLoss") or stats.get("avgLoss") or 0.0)
        net_win_rate = float(stats.get("netWinRate") or win_rate)
        score = net_avg_pnl_short * 100

        rows.append(
            {
                **query,
                "count": count,
                "winRate": win_rate,
                "avgPnL_short": avg_pnl_short,
                "avgGain_short": avg_gain_short,
                "avgLoss_short": avg_loss_short,
                "netAvgPnL_short": net_avg_pnl_short,
                "netAvgGain_short": net_avg_gain_short,
                "netAvgLoss_short": net_avg_loss_short,
                "netWinRate": net_win_rate,
                "winCount": stats.get("winCount"),
                "lossCount": stats.get("lossCount"),
                "netWinCount": stats.get("netWinCount", stats.get("winCount")),
                "netLossCount": stats.get("netLossCount", stats.get("lossCount")),
                "score": score,
                "error": stats.get("error", ""),
            }
        )

    if not rows:
        print("No results.")
        return

    fieldnames = list(rows[0].keys())
    with all_csv.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)

    filtered = [
        r
        for r in rows
        if r["error"] == ""
        and r["count"] >= args.min_count
        and r["netWinRate"] >= args.min_winrate
        and r["netAvgPnL_short"] > 0
    ]
    filtered.sort(key=lambda x: (x["score"], x["netWinRate"], x["count"]), reverse=True)
    top_rows = filtered[: args.top]

    with top_csv.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(top_rows)

    print(f"Total combos: {total}")
    print(f"All results: {all_csv}")
    print(f"Top results: {top_csv}")
    print(f"Qualified: {len(filtered)}")
    for i, r in enumerate(top_rows, start=1):
        print(
            f"{i:>2}. score={r['score']:.4f} "
            f"netWinRate={r['netWinRate']:.3f} count={r['count']} "
            f"h={r['horizon']} body={r['body_ratio']} tp={r['take_profit']} "
            f"atr={r['atr_enabled']}/{r['atr_period']}/{r['atr_multiplier']} "
            f"cost={r['cost_bps']}bps"
        )


if __name__ == "__main__":
    main()
