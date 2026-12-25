"""Order book analytics: spread, depth imbalance, liquidity zones.

Pure functions over (price, volume) levels — no I/O, no DB. Methodology
is documented inline so it's auditable, not a black box.
"""

from dataclasses import dataclass
from decimal import ROUND_FLOOR, Decimal

from app.providers.base import PriceLevel

DEPTH_LEVELS_FOR_IMBALANCE = 20


@dataclass(frozen=True)
class SnapshotMetrics:
    best_bid: Decimal
    best_ask: Decimal
    mid_price: Decimal
    spread: Decimal
    spread_bps: Decimal  # spread as a fraction of mid price, in basis points
    bid_depth_usd: Decimal  # notional value of the top N bid levels
    ask_depth_usd: Decimal  # notional value of the top N ask levels
    imbalance: Decimal  # (bid_depth - ask_depth) / (bid_depth + ask_depth); range [-1, 1]


def compute_snapshot_metrics(
    bids: list[PriceLevel],
    asks: list[PriceLevel],
    depth_levels: int = DEPTH_LEVELS_FOR_IMBALANCE,
) -> SnapshotMetrics:
    if not bids or not asks:
        raise ValueError("order book snapshot must have at least one bid and one ask")

    best_bid = bids[0][0]
    best_ask = asks[0][0]
    mid_price = (best_bid + best_ask) / 2
    spread = best_ask - best_bid
    spread_bps = (spread / mid_price) * 10_000 if mid_price else Decimal(0)

    bid_depth_usd = sum((price * volume for price, volume in bids[:depth_levels]), Decimal(0))
    ask_depth_usd = sum((price * volume for price, volume in asks[:depth_levels]), Decimal(0))
    total_depth = bid_depth_usd + ask_depth_usd
    imbalance = (bid_depth_usd - ask_depth_usd) / total_depth if total_depth else Decimal(0)

    return SnapshotMetrics(
        best_bid=best_bid,
        best_ask=best_ask,
        mid_price=mid_price,
        spread=spread,
        spread_bps=spread_bps,
        bid_depth_usd=bid_depth_usd,
        ask_depth_usd=ask_depth_usd,
        imbalance=imbalance,
    )


@dataclass(frozen=True)
class LiquidityZone:
    price_low: Decimal
    price_high: Decimal
    volume: Decimal
    side: str  # "bid" | "ask"


def detect_liquidity_zones(
    levels: list[PriceLevel],
    side: str,
    mid_price: Decimal,
    bin_pct: Decimal = Decimal("0.001"),
    top_n: int = 3,
) -> list[LiquidityZone]:
    """Bucket price levels into bins of width `bin_pct` * mid_price and
    sum volume per bin. Returns the top_n highest-volume bins as zones.

    This is a density-clustering heuristic (largest resting volume at a
    price), not a statistical or predictive model — it answers "where is
    size currently resting in the book," nothing more.
    """
    if not levels or mid_price <= 0:
        return []

    bin_width = mid_price * bin_pct
    if bin_width <= 0:
        return []

    # Floor division, not truncation-toward-zero: with int() truncation,
    # a price just below mid_price (bucket -0.x) and a price just above
    # it (bucket 0.x) BOTH truncate to bucket 0 — a double-wide bucket
    # straddling mid_price that silently merges the nearest bid and ask
    # levels into one "zone" with an identical price range on both
    # sides. Flooring guarantees every bid (price < mid_price) lands in
    # a bucket index < 0 and every ask (price > mid_price) in index >=
    # 0, so bid-side and ask-side zones can never share a price range.
    buckets: dict[int, Decimal] = {}
    for price, volume in levels:
        quotient = (price - mid_price) / bin_width
        bucket_index = int(quotient.to_integral_value(rounding=ROUND_FLOOR))
        buckets[bucket_index] = buckets.get(bucket_index, Decimal(0)) + volume

    ranked = sorted(buckets.items(), key=lambda kv: kv[1], reverse=True)[:top_n]

    zones = [
        LiquidityZone(
            price_low=mid_price + bucket_index * bin_width,
            price_high=mid_price + (bucket_index + 1) * bin_width,
            volume=volume,
            side=side,
        )
        for bucket_index, volume in ranked
    ]
    return sorted(zones, key=lambda z: z.price_low)
