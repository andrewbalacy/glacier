from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


@dataclass(frozen=True)
class Candle:
    ts: datetime  # UTC, candle open time
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal
    vwap: Decimal | None
    trade_count: int | None
    is_final: bool  # False for the current, still-forming candle


# (price, volume) pairs. Bids sorted best-first (highest price first);
# asks sorted best-first (lowest price first).
PriceLevel = tuple[Decimal, Decimal]


@dataclass(frozen=True)
class OrderBookSnapshot:
    bids: list[PriceLevel]
    asks: list[PriceLevel]


class MarketDataProvider(ABC):
    """Common interface for exchange market data sources.

    Call sites depend only on this interface, never on a concrete
    provider, so a second exchange can be added without touching
    ingestion or routing code.
    """

    code: str

    @abstractmethod
    async def get_ohlc(self, pair: str, interval_minutes: int) -> list[Candle]:
        """Fetch recent OHLCV candles for a provider-specific pair code."""
        raise NotImplementedError

    @abstractmethod
    async def get_order_book(self, pair: str, count: int) -> OrderBookSnapshot:
        """Fetch a point-in-time order book snapshot for a pair."""
        raise NotImplementedError
