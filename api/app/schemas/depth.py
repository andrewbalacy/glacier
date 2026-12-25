from datetime import datetime

from pydantic import BaseModel


class DepthLevel(BaseModel):
    price: float
    volume: float


class LiquidityZoneOut(BaseModel):
    price_low: float
    price_high: float
    volume: float
    side: str


class DepthOut(BaseModel):
    symbol: str
    best_bid: float
    best_ask: float
    mid_price: float
    spread: float
    spread_bps: float
    bid_depth_usd: float
    ask_depth_usd: float
    imbalance: float
    bids: list[DepthLevel]
    asks: list[DepthLevel]
    zones: list[LiquidityZoneOut]
    as_of: datetime


class SpreadHistoryPoint(BaseModel):
    ts: datetime
    spread_bps: float
    imbalance: float
