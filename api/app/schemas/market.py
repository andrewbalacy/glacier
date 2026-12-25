from datetime import datetime

from pydantic import BaseModel


class AssetSummary(BaseModel):
    symbol: str
    name: str
    price: float
    change_24h: float
    change_pct_24h: float
    high_24h: float
    low_24h: float
    volume_24h: float
    as_of: datetime
    ingested_at: datetime
    is_demo: bool


class CandleOut(BaseModel):
    ts: datetime
    open: float
    high: float
    low: float
    close: float
    volume: float
    is_final: bool
