import random

import pandas as pd

from app.analytics.regime import classify_regime

# Small params so a short, easy-to-reason-about series is sufficient —
# the default fast=12/slow=26 would need 30+ bars to produce a signal.
PARAMS = dict(fast=3, slow=5, atr_period=5, vol_lookback=15)


def _random_walk_frame(
    *, start: float, n: int, drift: float, daily_vol: float, seed: int
) -> pd.DataFrame:
    """Seeded random walk, not a deterministic ramp — a constant-step
    ramp gives a perfectly monotonic true range that Wilder's EWM only
    ever asymptotically flattens, so scipy.stats.percentileofscore
    (rank-based) ranks the latest point as an extreme no matter how
    small the residual drift is. Real daily OHLC data doesn't have
    that degenerate property; a random walk with per-bar-independent
    noise does, which is what the volatility-percentile check actually
    needs to be exercised meaningfully.
    """
    rng = random.Random(seed)
    closes, highs, lows = [], [], []
    price = start
    for _ in range(n):
        price += drift + rng.uniform(-daily_vol, daily_vol)
        spread = daily_vol * rng.uniform(0.3, 0.7)
        closes.append(price)
        highs.append(price + spread)
        lows.append(price - spread)
    index = pd.date_range("2026-01-01", periods=n, freq="D", tz="UTC")
    return pd.DataFrame({"close": closes, "high": highs, "low": lows}, index=index)


def _frame(closes: list[float], highs: list[float] | None = None, lows: list[float] | None = None):
    highs = highs or [c + 0.3 for c in closes]
    lows = lows or [c - 0.3 for c in closes]
    return pd.DataFrame(
        {"close": closes, "high": highs, "low": lows},
        index=pd.date_range("2026-01-01", periods=len(closes), freq="D", tz="UTC"),
    )


def test_steady_uptrend_classified_trending_up():
    df = _random_walk_frame(start=10_000.0, n=60, drift=25.0, daily_vol=8.0, seed=1)

    result = classify_regime(df, **PARAMS)

    assert result.regime == "trending_up"
    assert 0.0 <= result.confidence <= 1.0
    assert result.method  # non-empty — method must always be stated


def test_steady_downtrend_classified_trending_down():
    df = _random_walk_frame(start=10_000.0, n=60, drift=-25.0, daily_vol=8.0, seed=2)

    result = classify_regime(df, **PARAMS)

    assert result.regime == "trending_down"


def test_no_drift_random_walk_classified_ranging():
    df = _random_walk_frame(start=10_000.0, n=60, drift=0.0, daily_vol=8.0, seed=3)

    result = classify_regime(df, **PARAMS)

    assert result.regime == "ranging"


def test_sudden_range_spike_classified_high_volatility():
    closes = [100.0] * 14 + [100.0, 101.0, 99.0, 102.0, 98.0, 103.0]
    # Constant tiny daily range for the first 14 bars, then a sharp
    # widening of high-low range for the last 6 — the latest true range
    # should sit far above its own trailing history.
    highs = [100.1] * 14 + [100.1, 103.0, 103.0, 106.0, 103.0, 108.0]
    lows = [99.9] * 14 + [99.9, 99.0, 96.0, 99.0, 93.0, 98.0]

    result = classify_regime(_frame(closes, highs, lows), **PARAMS)

    assert result.regime == "high_volatility"


def test_insufficient_history_does_not_crash():
    result = classify_regime(_frame([100.0, 101.0, 99.0]), **PARAMS)
    assert result.regime == "ranging"
    assert result.method
