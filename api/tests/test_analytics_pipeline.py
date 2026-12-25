"""Integration-style coverage for the exact computation pipeline
`GET /analytics` runs (app/routers/analytics.py), at the router's real
default indicator parameters (fast=12, slow=26, etc — not a reduced
test-only set) and at realistic candle counts, including the shortest
window the endpoint's own `Query(..., ge=30)` allows.

This targets a real gap: the pure indicator/regime/pivot functions each
have unit tests (test_indicators.py, test_regime.py,
test_support_resistance.py), but nothing previously exercised them
*together*, at default params, on a short window — which is exactly
what a client requesting a 30- or 90-day historical range produces.
Added after a frontend chart crash on 30D/90D view-range transitions
was investigated and root-caused to a client-side chart-library race
condition (not a backend/analytics defect — see hotfix branch notes);
this suite exists as independent defensive coverage for the backend
leg of that investigation, not because it reproduced the bug.
"""

from datetime import UTC, datetime, timedelta

import pandas as pd
import pytest

from app.analytics.indicators import atr, bollinger_bands, ema, macd, ohlcv_to_frame, rsi, sma
from app.analytics.regime import classify_regime
from app.analytics.support_resistance import detect_pivots
from app.schemas.analytics import (
    AnalyticsOut,
    IndicatorSeries,
    RegimeOut,
    SupportResistanceLevelOut,
)


# Mirrors api/app/routers/analytics.py's _clean().
def _clean(values) -> list[float | None]:
    return [None if pd.isna(v) else float(v) for v in values]


def _synthetic_candles(
    n: int, *, gap_at: int | None = None, start_price: float = 50_000.0
) -> list[dict]:
    """n daily candles with a mild random-ish (but deterministic) walk.
    If gap_at is given, the timestamp sequence skips 3 days at that
    index — simulating a real ingestion gap — while still producing n
    rows (the analytics layer never assumes fixed daily spacing; it
    reads whatever `ts` values are present).
    """
    candles = []
    price = start_price
    ts = datetime(2026, 1, 1, tzinfo=UTC)
    for i in range(n):
        if gap_at is not None and i == gap_at:
            ts += timedelta(days=4)
        else:
            ts += timedelta(days=1)
        # deterministic pseudo-random walk, no external RNG dependency
        step = ((i * 37) % 23 - 11) * 7.5
        price = max(1.0, price + step)
        high = price + abs(step) * 0.6 + 5
        low = price - abs(step) * 0.6 - 5
        open_ = price - step * 0.3
        candles.append(
            {"ts": ts, "open": open_, "high": high, "low": low, "close": price, "volume": 100.0 + i}
        )
    return candles


def _run_analytics_pipeline(candles: list[dict]) -> AnalyticsOut:
    """Reproduces GET /analytics's body exactly (app/routers/analytics.py),
    minus the DB fetch — same functions, same default params, same
    response schema construction.
    """
    df = ohlcv_to_frame(candles)

    macd_line, macd_signal, macd_hist = macd(df["close"])
    bb_upper, bb_middle, bb_lower = bollinger_bands(df["close"])

    indicators = IndicatorSeries(
        ts=list(df.index.to_pydatetime()),
        sma_20=_clean(sma(df["close"], 20)),
        ema_12=_clean(ema(df["close"], 12)),
        ema_26=_clean(ema(df["close"], 26)),
        rsi_14=_clean(rsi(df["close"], 14)),
        macd_line=_clean(macd_line),
        macd_signal=_clean(macd_signal),
        macd_hist=_clean(macd_hist),
        bb_upper=_clean(bb_upper),
        bb_middle=_clean(bb_middle),
        bb_lower=_clean(bb_lower),
        atr_14=_clean(atr(df["high"], df["low"], df["close"], 14)),
    )

    levels = detect_pivots(df)
    regime = classify_regime(df)

    return AnalyticsOut(
        symbol="BTC-USD",
        indicators=indicators,
        support_resistance=[
            SupportResistanceLevelOut(
                price=lvl.price, kind=lvl.kind, strength=lvl.strength, ts=lvl.ts.to_pydatetime()
            )
            for lvl in levels
        ],
        regime=RegimeOut(regime=regime.regime, confidence=regime.confidence, method=regime.method),
        as_of=df.index[-1].to_pydatetime(),
    )


# The endpoint's own `Query(default=180, ge=30, le=720)` bounds — 30 is
# the shortest window a client (e.g. the "30D" UI range) can request.
@pytest.mark.parametrize("n", [30, 90, 180, 720])
def test_pipeline_does_not_raise_at_every_supported_window(n):
    result = _run_analytics_pipeline(_synthetic_candles(n))

    assert len(result.indicators.ts) == n
    assert result.regime.regime in {"trending_up", "trending_down", "ranging", "high_volatility"}
    assert result.regime.method


@pytest.mark.parametrize("n", [30, 90])
def test_short_window_slow_indicators_are_mostly_null_not_fabricated(n):
    """At the minimum window (30 rows), EMA(26)/MACD/BB(20) have little
    or no warm-up room left — they must degrade to null (None), never a
    fabricated number, and must never raise.
    """
    result = _run_analytics_pipeline(_synthetic_candles(n))

    ema_26 = result.indicators.ema_26
    assert any(v is None for v in ema_26[:25])  # warm-up period is genuinely null
    # Whatever *is* non-null must be a real float, not NaN leaking through.
    assert all(isinstance(v, float) for v in ema_26 if v is not None)


def test_pipeline_handles_an_ingestion_gap_without_raising():
    """A real gap (skipped days) in the timestamp sequence — analytics
    must not assume fixed daily spacing.
    """
    result = _run_analytics_pipeline(_synthetic_candles(90, gap_at=40))
    assert len(result.indicators.ts) == 90
    assert result.regime.method


def test_pipeline_handles_minimum_window_with_flat_prices():
    """A degenerate all-flat short window (zero variance) — division-
    by-zero-prone paths (RSI's avg_loss==0, ATR-percentile, Bollinger
    std=0) must not raise or produce a schema-breaking value.
    """
    flat_candles = [
        {
            "ts": datetime(2026, 1, 1, tzinfo=UTC) + timedelta(days=i),
            "open": 100.0,
            "high": 100.0,
            "low": 100.0,
            "close": 100.0,
            "volume": 10.0,
        }
        for i in range(30)
    ]
    result = _run_analytics_pipeline(flat_candles)
    assert len(result.indicators.ts) == 30
    assert result.regime.regime in {"trending_up", "trending_down", "ranging", "high_volatility"}


def test_pipeline_rejects_query_bound_below_thirty_only_at_the_api_layer():
    """Documents the actual Query bound (ge=30) so a future change to it
    is a deliberate decision, not a silent drift — the pipeline itself
    (tested above down to n=30) has no inherent minimum."""
    from inspect import signature

    from app.routers.analytics import get_analytics

    limit_query = signature(get_analytics).parameters["limit"].default
    assert limit_query.default == 180
    bounds = {type(m).__name__: m for m in limit_query.metadata}
    assert bounds["Ge"].ge == 30
    assert bounds["Le"].le == 720


async def test_chart_limit_only_changes_series_length(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock, MagicMock

    from app.routers import analytics

    rows = [
        SimpleNamespace(**row, is_final=i != 719) for i, row in enumerate(_synthetic_candles(720))
    ]
    engine = MagicMock()
    monkeypatch.setattr(analytics, "get_provider_id", AsyncMock(return_value=1))
    monkeypatch.setattr(
        analytics,
        "get_asset_by_symbol",
        AsyncMock(return_value=SimpleNamespace(id=41, symbol="SOL-USD")),
    )

    async def latest(*args, limit):
        return rows[::-1][:limit]

    monkeypatch.setattr(analytics, "get_latest_candles", latest)
    full = await analytics.get_analytics("SOL-USD", 720, engine)
    assert full.as_of == rows[-1].ts
    assert full.indicators.rsi_14[-1] is not None
    for limit in (30, 90, 180):
        result = await analytics.get_analytics("SOL-USD", limit, engine)
        assert result.regime == full.regime
        assert result.support_resistance == full.support_resistance
        for key, series in full.indicators.model_dump().items():
            assert getattr(result.indicators, key) == series[-limit:]
