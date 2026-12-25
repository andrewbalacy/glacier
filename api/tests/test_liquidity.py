from decimal import Decimal

import pytest

from app.analytics.liquidity import compute_snapshot_metrics, detect_liquidity_zones


def test_snapshot_metrics_hand_verified():
    bids = [(Decimal("99"), Decimal("5"))]
    asks = [(Decimal("101"), Decimal("5"))]

    m = compute_snapshot_metrics(bids, asks)

    assert m.best_bid == Decimal("99")
    assert m.best_ask == Decimal("101")
    assert m.mid_price == Decimal("100")
    assert m.spread == Decimal("2")
    assert m.spread_bps == Decimal("200")
    assert m.bid_depth_usd == Decimal("495")  # 99 * 5
    assert m.ask_depth_usd == Decimal("505")  # 101 * 5
    assert m.imbalance == Decimal("-0.01")  # (495 - 505) / 1000


def test_snapshot_metrics_truncates_to_depth_levels():
    bids = [
        (Decimal("100"), Decimal("1")),
        (Decimal("99"), Decimal("1")),
        (Decimal("98"), Decimal("1")),
    ]
    asks = [
        (Decimal("101"), Decimal("1")),
        (Decimal("102"), Decimal("1")),
        (Decimal("103"), Decimal("1")),
    ]

    m = compute_snapshot_metrics(bids, asks, depth_levels=2)

    assert m.bid_depth_usd == Decimal("199")  # 100 + 99, third level excluded
    assert m.ask_depth_usd == Decimal("203")  # 101 + 102, third level excluded


def test_snapshot_metrics_requires_nonempty_book():
    with pytest.raises(ValueError):
        compute_snapshot_metrics([], [(Decimal("101"), Decimal("1"))])


def test_detect_liquidity_zones_clusters_dominant_bucket():
    # Bins are 0.1 wide around mid=100. 100.00 and 100.05 both floor
    # into [100.0, 100.1) (volumes 1 + 5 = 6); 100.10 floors into
    # [100.1, 100.2) (volume 1); 99.95 and 99.90 floor into
    # [99.9, 100.0) (volumes 1 + 1 = 2) — note 99.95 is *not* in the
    # same bucket as 100.00 despite being closer to mid_price than
    # 99.90 is, because flooring (not truncation) is what keeps
    # below-mid and above-mid prices in disjoint buckets.
    levels = [
        (Decimal("100.00"), Decimal("1")),
        (Decimal("100.05"), Decimal("5")),
        (Decimal("100.10"), Decimal("1")),
        (Decimal("99.95"), Decimal("1")),
        (Decimal("99.90"), Decimal("1")),
    ]

    zones = detect_liquidity_zones(levels, side="bid", mid_price=Decimal("100"))

    assert len(zones) == 3
    assert zones[0].price_low == Decimal("99.9")
    assert zones[0].price_high == Decimal("100.0")
    assert zones[0].volume == Decimal("2")
    assert zones[1].price_low == Decimal("100.0")
    assert zones[1].price_high == Decimal("100.1")
    assert zones[1].volume == Decimal("6")
    assert zones[2].price_low == Decimal("100.1")
    assert zones[2].price_high == Decimal("100.2")
    assert zones[2].volume == Decimal("1")
    assert all(z.side == "bid" for z in zones)


def test_detect_liquidity_zones_handles_empty_book():
    assert detect_liquidity_zones([], side="ask", mid_price=Decimal("100")) == []


def test_bid_and_ask_zones_never_share_a_price_range():
    # Regression test: a price just below mid_price and a price just
    # above it used to both truncate into bucket index 0 (int() rounds
    # toward zero), producing an identical [mid, mid+bin_width) range
    # for both a bid zone and an ask zone — a real book can never have
    # resting bids *above* its own mid price, so that was a bug, not a
    # coincidence. Observed live: a bid zone and an ask zone both
    # reported as exactly [50359.45, 50409.80945).
    mid = Decimal("100")
    bid_levels = [(Decimal("99.99"), Decimal("10"))]  # just below mid
    ask_levels = [(Decimal("100.01"), Decimal("10"))]  # just above mid

    bid_zones = detect_liquidity_zones(bid_levels, side="bid", mid_price=mid)
    ask_zones = detect_liquidity_zones(ask_levels, side="ask", mid_price=mid)

    bid_ranges = {(z.price_low, z.price_high) for z in bid_zones}
    ask_ranges = {(z.price_low, z.price_high) for z in ask_zones}
    assert bid_ranges.isdisjoint(ask_ranges)
    assert all(low < mid for low, _ in bid_ranges)
    assert all(low >= mid for low, _ in ask_ranges)
