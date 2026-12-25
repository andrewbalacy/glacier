"""Rule-based market regime classification.

Method (checked in this order, documented in `RegimeResult.method` on
every result so it's auditable, not a black box):

1. High volatility: today's ATR-as-%-of-price sits at or above the
   85th percentile of its own trailing `vol_lookback`-bar history
   (scipy.stats.percentileofscore). Volatility is checked first because
   a trend signal inside a volatility spike is unreliable.
2. Trending up / down: fast EMA vs. slow EMA separated by more than
   `trend_threshold_pct` of price, AND the fast EMA has moved in that
   same direction over the last 5 bars (confirms direction, not just
   current separation).
3. Otherwise: ranging.

This is a heuristic, not a statistical or predictive model — it
describes recent price behavior, not a forecast.
"""

from dataclasses import dataclass

import pandas as pd
from scipy import stats

from app.analytics.indicators import atr, ema

TREND_THRESHOLD_PCT = 0.002
HIGH_VOLATILITY_PERCENTILE = 85.0


@dataclass(frozen=True)
class RegimeResult:
    regime: str  # "trending_up" | "trending_down" | "ranging" | "high_volatility"
    confidence: float  # in [0, 1]
    method: str


def classify_regime(
    df: pd.DataFrame,
    fast: int = 12,
    slow: int = 26,
    atr_period: int = 14,
    vol_lookback: int = 60,
) -> RegimeResult:
    close, high, low = df["close"], df["high"], df["low"]

    ema_fast = ema(close, fast)
    ema_slow = ema(close, slow)
    atr_pct = atr(high, low, close, atr_period) / close

    valid_atr_pct = atr_pct.dropna()
    if len(valid_atr_pct) >= 5:
        latest_atr_pct = valid_atr_pct.iloc[-1]
        window = valid_atr_pct.iloc[-vol_lookback:]
        percentile = stats.percentileofscore(window, latest_atr_pct)
    else:
        percentile = 50.0

    if percentile >= HIGH_VOLATILITY_PERCENTILE:
        return RegimeResult(
            regime="high_volatility",
            confidence=min(percentile / 100, 1.0),
            method=f"atr_pct percentile >= {HIGH_VOLATILITY_PERCENTILE} of trailing "
            f"{vol_lookback} bars",
        )

    if ema_fast.notna().sum() < 6 or ema_slow.isna().all():
        return RegimeResult(
            regime="ranging", confidence=0.5, method="insufficient history for trend signal"
        )

    ema_diff_pct = (ema_fast.iloc[-1] - ema_slow.iloc[-1]) / close.iloc[-1]
    fast_slope = ema_fast.iloc[-1] - ema_fast.iloc[-6]

    if ema_diff_pct > TREND_THRESHOLD_PCT and fast_slope > 0:
        return RegimeResult(
            regime="trending_up",
            confidence=min(abs(ema_diff_pct) * 50, 1.0),
            method=f"ema_fast > ema_slow by > {TREND_THRESHOLD_PCT:.1%} and rising over 5 bars",
        )

    if ema_diff_pct < -TREND_THRESHOLD_PCT and fast_slope < 0:
        return RegimeResult(
            regime="trending_down",
            confidence=min(abs(ema_diff_pct) * 50, 1.0),
            method=f"ema_fast < ema_slow by > {TREND_THRESHOLD_PCT:.1%} and falling over 5 bars",
        )

    return RegimeResult(
        regime="ranging",
        confidence=1.0 - min(abs(ema_diff_pct) * 50, 1.0),
        method="no sustained ema separation beyond threshold",
    )
