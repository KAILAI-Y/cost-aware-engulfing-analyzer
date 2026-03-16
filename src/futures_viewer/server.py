from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from .market import HQ
from .paths import FRONTEND_DIR
from .signals_engine import detect_bearish_engulfing
from .signal_store import SignalStore
from .storage import get_file_json, safe_data_path, set_file_json


def create_app(static_dir: Path | None = None) -> Flask:
    """Factory that wires up the Flask app and routes."""

    static_folder = static_dir or FRONTEND_DIR
    app = Flask(__name__, static_folder=str(static_folder), static_url_path="")
    CORS(app)

    hq_service = HQ()
    signal_store = SignalStore()

    @app.route("/")
    def index():
        return send_from_directory(static_folder, "futures-mgc-longshort.html")

    @app.route("/api/contracts")
    def api_contracts():
        time = request.args.get("time")
        try:
            contracts = hq_service.get_contracts(time)
            return jsonify(contracts)
        except Exception as exc:  # pragma: no cover
            return jsonify({"error": str(exc)}), 500

    @app.route("/api/stock")
    def api_stock():
        code = request.args.get("code")
        time = request.args.get("time")
        quote_type = request.args.get("type")
        timestamp = request.args.get("t")
        try:
            doc = hq_service.get_stock(code, time, quote_type)
            if doc is None:
                return jsonify({"error": "contract not found"}), 404
            return jsonify({"data": doc, "timestamp": timestamp})
        except Exception as exc:  # pragma: no cover
            return jsonify({"error": str(exc)}), 500

    @app.route("/api/signals")
    def api_signals():
        code = request.args.get("code") or "MGCJ6"
        time = request.args.get("time")
        quote_type = request.args.get("type") or "m1"
        timestamp = request.args.get("t")
        source = request.args.get("source", "auto")
        horizon = request.args.get("horizon", type=int)
        body_ratio = request.args.get("body_ratio", type=float)
        lookback = request.args.get("lookback", type=int)
        volume_window = request.args.get("volume_window", type=int)
        boundary_buffer = request.args.get("boundary_buffer", type=int)
        take_profit = request.args.get("take_profit", type=float)
        atr_enabled = request.args.get("atr_enabled", "0").lower() in {"1", "true", "yes", "on"}
        atr_period = request.args.get("atr_period", type=int)
        atr_multiplier = request.args.get("atr_multiplier", type=float)
        cost_bps = request.args.get("cost_bps", type=float)
        if not horizon or horizon <= 0:
            horizon = 5
        body_ratio = body_ratio if body_ratio is not None and body_ratio > 0 else 1.05
        lookback = lookback if lookback is not None and lookback > 0 else 20
        volume_window = volume_window if volume_window is not None and volume_window > 0 else 10
        # 0 is a valid input: do not fallback to default when boundary_buffer=0.
        boundary_buffer = boundary_buffer if boundary_buffer is not None and boundary_buffer >= 0 else 5
        take_profit = take_profit if take_profit is not None and take_profit > 0 else None
        atr_period = atr_period if atr_period is not None and atr_period > 1 else 14
        atr_multiplier = atr_multiplier if atr_multiplier is not None and atr_multiplier > 0 else 2.0
        cost_bps = cost_bps if cost_bps is not None and cost_bps >= 0 else 0.0

        if source == "manual":
            signals = signal_store.get_signals(time)
            stats = {
                "count": len(signals),
                "winRate": None,
                "avgPnL": None,
                "avgGain": None,
                "avgLoss": None,
                "winCount": None,
                "lossCount": None,
                "horizon": horizon,
                "bodyRatio": body_ratio,
                "lookback": lookback,
                "volumeWindow": volume_window,
                "boundaryBuffer": boundary_buffer,
                "takeProfit": take_profit,
                "atrEnabled": atr_enabled,
                "atrPeriod": atr_period,
                "atrMultiplier": atr_multiplier,
                "costBps": cost_bps,
            }
        else:
            stock = hq_service.get_stock(code, time, quote_type)
            bars = stock.get("data") if stock else []
            signals, stats = detect_bearish_engulfing(
                bars or [],
                code=code,
                target_horizon=horizon,
                body_ratio=body_ratio,
                lookback=lookback,
                volume_window=volume_window,
                boundary_buffer=boundary_buffer,
                take_profit=take_profit,
                atr_enabled=atr_enabled,
                atr_period=atr_period,
                atr_multiplier=atr_multiplier,
                cost_bps=cost_bps,
            )
            stats.update(
                {
                    "horizon": horizon,
                    "bodyRatio": body_ratio,
                    "lookback": lookback,
                    "volumeWindow": volume_window,
                    "boundaryBuffer": boundary_buffer,
                    "takeProfit": take_profit,
                    "atrEnabled": atr_enabled,
                    "atrPeriod": atr_period,
                    "atrMultiplier": atr_multiplier,
                    "costBps": cost_bps,
                }
            )

        return jsonify({"data": {"signals": signals, "stats": stats}, "timestamp": timestamp})

    @app.route("/file", methods=["GET"])
    def read_file():
        path_param = request.args.get("path")
        try:
            file_path = safe_data_path(path_param)
        except ValueError as exc:
            return jsonify({"errCode": -1, "errMsg": str(exc)}), 400
        data = get_file_json(file_path)
        return jsonify(data)

    @app.route("/file", methods=["POST"])
    def write_file():
        payload = request.get_json(silent=True) or {}
        path_param = payload.get("path")
        data = payload.get("data")
        try:
            file_path = safe_data_path(path_param)
            set_file_json(file_path, data)
        except ValueError as exc:
            return jsonify({"errCode": -1, "errMsg": str(exc)}), 400
        return jsonify({"errCode": 0, "errMsg": "ok"})

    return app


if __name__ == "__main__":  # pragma: no cover
    flask_app = create_app()
    port = int(os.environ.get("PORT", 5000))
    flask_app.run(host="0.0.0.0", port=port)
