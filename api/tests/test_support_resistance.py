import pandas as pd

from app.analytics.support_resistance import detect_pivots

# Hand-constructed series with one obvious peak (idx 3, high=15), a
# second smaller peak (idx 6, high=13), and one obvious trough (idx 5,
# low=9) — verified by eye: each is strictly more extreme than its
# left=2/right=2 neighbors.
HIGHS = [10, 11, 12, 15, 12, 11, 13, 11, 10]
LOWS = [9, 10, 11, 13, 10, 9, 11, 9.5, 8]


def _frame() -> pd.DataFrame:
    return pd.DataFrame(
        {"high": HIGHS, "low": LOWS},
        index=pd.date_range("2026-01-01", periods=len(HIGHS), freq="D", tz="UTC"),
    )


def test_detects_expected_pivots_only():
    levels = detect_pivots(_frame(), left=2, right=2)

    by_price = {(lvl.kind, lvl.price): lvl for lvl in levels}

    assert set(by_price.keys()) == {("resistance", 15), ("resistance", 13), ("support", 9)}
    assert by_price[("resistance", 15)].ts == _frame().index[3]
    assert by_price[("support", 9)].ts == _frame().index[5]


def test_strength_counts_touches_within_tolerance():
    levels = detect_pivots(_frame(), left=2, right=2, tolerance_pct=0.002)
    by_price = {(lvl.kind, lvl.price): lvl for lvl in levels}

    # price=15: only its own bar's high is within 0.2% — no other bar
    # has a high or low near 15.
    assert by_price[("resistance", 15)].strength == 1
    # price=13: idx6's high (13) and idx3's low (13) are both touches.
    assert by_price[("resistance", 13)].strength == 2
    # price=9: idx0's low (9) and idx5's low (9) are both touches.
    assert by_price[("support", 9)].strength == 2


def test_empty_series_returns_no_levels():
    df = pd.DataFrame({"high": [], "low": []})
    assert detect_pivots(df) == []
