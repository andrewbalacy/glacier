"""Support/resistance level detection via fractal-style pivots.

Method: a bar is a pivot high (resistance) if its high is strictly
greater than every high in the `left` bars before and `right` bars
after it; a pivot low (support) is the mirror image on lows. This is
the standard "fractal" definition, not a statistical or predictive
model — it answers "where did price turn in this window," nothing
more. Strength is a touch count: how many other bars in the series
came within `tolerance_pct` of that price.
"""

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class Level:
    price: float
    kind: str  # "support" | "resistance"
    strength: int
    ts: pd.Timestamp


def _touch_count(price: float, highs: pd.Series, lows: pd.Series, tolerance_pct: float) -> int:
    tolerance = price * tolerance_pct
    touches_high = ((highs - price).abs() <= tolerance).sum()
    touches_low = ((lows - price).abs() <= tolerance).sum()
    return int(touches_high + touches_low)


def detect_pivots(
    df: pd.DataFrame, left: int = 2, right: int = 2, tolerance_pct: float = 0.002
) -> list[Level]:
    highs, lows = df["high"], df["low"]
    n = len(df)
    levels: list[Level] = []

    for i in range(left, n - right):
        h, lo = highs.iloc[i], lows.iloc[i]

        is_pivot_high = (h > highs.iloc[i - left : i]).all() and (
            h > highs.iloc[i + 1 : i + right + 1]
        ).all()
        if is_pivot_high:
            levels.append(
                Level(
                    price=h,
                    kind="resistance",
                    strength=_touch_count(h, highs, lows, tolerance_pct),
                    ts=df.index[i],
                )
            )

        is_pivot_low = (lo < lows.iloc[i - left : i]).all() and (
            lo < lows.iloc[i + 1 : i + right + 1]
        ).all()
        if is_pivot_low:
            levels.append(
                Level(
                    price=lo,
                    kind="support",
                    strength=_touch_count(lo, highs, lows, tolerance_pct),
                    ts=df.index[i],
                )
            )

    return levels
