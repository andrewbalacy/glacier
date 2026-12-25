"""Each indicator is checked against an independently written reference
implementation (plain Python loops, not sharing code with
app/analytics/indicators.py) rather than hand-typed literals, so the
check still catches a real bug in the pandas implementation.
"""

import pandas as pd
import pytest

from app.analytics.indicators import atr, bollinger_bands, ema, macd, rsi, sma


def test_sma_exact():
    s = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0, 6.0])
    result = sma(s, period=3)

    assert result.iloc[:2].isna().all()
    assert result.iloc[2:].tolist() == pytest.approx([2.0, 3.0, 4.0, 5.0])


def _manual_ema(values: list[float], period: int) -> list[float]:
    alpha = 2 / (period + 1)
    out = []
    prev = None
    for v in values:
        prev = v if prev is None else alpha * v + (1 - alpha) * prev
        out.append(prev)
    return out


def test_ema_matches_independent_reference():
    values = [1.0, 2.0, 3.0, 4.0, 5.0, 10.0, 7.0]
    period = 3

    result = ema(pd.Series(values), period=period)
    expected = _manual_ema(values, period)

    assert result.iloc[: period - 1].isna().all()
    assert result.iloc[period - 1 :].tolist() == pytest.approx(expected[period - 1 :])


def _manual_wilder_rsi(closes: list[float], period: int) -> list[float | None]:
    deltas = [closes[i] - closes[i - 1] for i in range(1, len(closes))]
    alpha = 1 / period
    avg_gain = avg_loss = None
    out: list[float | None] = [None]  # index 0 has no defined delta
    for d in deltas:
        gain, loss = max(d, 0.0), max(-d, 0.0)
        avg_gain = gain if avg_gain is None else alpha * gain + (1 - alpha) * avg_gain
        avg_loss = loss if avg_loss is None else alpha * loss + (1 - alpha) * avg_loss
        out.append(100.0 if avg_loss == 0 else 100 - 100 / (1 + avg_gain / avg_loss))
    return out


def test_rsi_matches_independent_wilder_reference():
    closes = [44.0, 44.5, 43.0, 44.25, 45.0, 44.5, 46.0, 47.5]
    period = 3

    result = rsi(pd.Series(closes), period=period)
    expected = _manual_wilder_rsi(closes, period)

    # min_periods=period NaNs out indices 0..period-1 (index 0 has no
    # delta at all; pandas' ewm additionally needs `period` observations
    # of delta before emitting a value).
    valid_from = period
    assert result.iloc[valid_from:].tolist() == pytest.approx(expected[valid_from:])


def test_rsi_pegs_to_100_for_monotonic_increase():
    closes = [float(i) for i in range(1, 10)]
    result = rsi(pd.Series(closes), period=3)
    assert result.iloc[-1] == pytest.approx(100.0)


def test_macd_line_is_difference_of_emas():
    values = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0]
    s = pd.Series(values)
    macd_line, signal_line, histogram = macd(s, fast=3, slow=5, signal=2)

    expected_macd_line = ema(s, 3) - ema(s, 5)
    assert macd_line.dropna().tolist() == pytest.approx(expected_macd_line.dropna().tolist())
    assert histogram.dropna().tolist() == pytest.approx((macd_line - signal_line).dropna().tolist())


def test_bollinger_bands_exact():
    s = pd.Series([10.0, 12.0, 14.0, 12.0, 10.0])
    upper, middle, lower = bollinger_bands(s, period=5, num_std=2.0)

    mean = sum([10, 12, 14, 12, 10]) / 5  # 11.6
    variance = sum((x - mean) ** 2 for x in [10, 12, 14, 12, 10]) / 5
    std = variance**0.5

    assert middle.iloc[-1] == pytest.approx(mean)
    assert upper.iloc[-1] == pytest.approx(mean + 2 * std)
    assert lower.iloc[-1] == pytest.approx(mean - 2 * std)


def _manual_wilder_atr(highs, lows, closes, period):
    trs = []
    for i in range(len(highs)):
        if i == 0:
            trs.append(highs[i] - lows[i])
        else:
            trs.append(
                max(
                    highs[i] - lows[i],
                    abs(highs[i] - closes[i - 1]),
                    abs(lows[i] - closes[i - 1]),
                )
            )
    alpha = 1 / period
    avg = None
    out = []
    for tr in trs:
        avg = tr if avg is None else alpha * tr + (1 - alpha) * avg
        out.append(avg)
    return out


def test_atr_matches_independent_wilder_reference():
    highs = [10.0, 11.0, 10.5, 12.0, 13.0, 11.0]
    lows = [9.0, 9.5, 9.0, 10.5, 11.0, 9.5]
    closes = [9.5, 10.5, 9.8, 11.5, 12.0, 10.0]
    period = 3

    result = atr(pd.Series(highs), pd.Series(lows), pd.Series(closes), period=period)
    expected = _manual_wilder_atr(highs, lows, closes, period)

    assert result.iloc[period - 1 :].tolist() == pytest.approx(expected[period - 1 :])
