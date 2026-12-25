from datetime import datetime

from pydantic import BaseModel


class IndicatorSeries(BaseModel):
    ts: list[datetime]
    sma_20: list[float | None]
    ema_12: list[float | None]
    ema_26: list[float | None]
    rsi_14: list[float | None]
    macd_line: list[float | None]
    macd_signal: list[float | None]
    macd_hist: list[float | None]
    bb_upper: list[float | None]
    bb_middle: list[float | None]
    bb_lower: list[float | None]
    atr_14: list[float | None]


class SupportResistanceLevelOut(BaseModel):
    price: float
    kind: str
    strength: int
    ts: datetime


class RegimeOut(BaseModel):
    regime: str
    confidence: float
    method: str


class AnalyticsOut(BaseModel):
    symbol: str
    indicators: IndicatorSeries
    support_resistance: list[SupportResistanceLevelOut]
    regime: RegimeOut
    as_of: datetime
