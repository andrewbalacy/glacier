from datetime import UTC, datetime
from decimal import Decimal

import httpx

from app.providers.base import Candle, MarketDataProvider, OrderBookSnapshot

KRAKEN_BASE_URL = "https://api.kraken.com/0/public"

# Kraken only accepts these interval values (minutes).
SUPPORTED_INTERVALS_MINUTES = {1, 5, 15, 30, 60, 240, 1440, 10080, 21600}


class KrakenApiError(RuntimeError):
    pass


class KrakenProvider(MarketDataProvider):
    code = "kraken"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    async def _get(self, path: str, params: dict) -> dict:
        if self._client is not None:
            response = await self._client.get(f"{KRAKEN_BASE_URL}{path}", params=params)
        else:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(f"{KRAKEN_BASE_URL}{path}", params=params)
        response.raise_for_status()
        payload = response.json()
        if payload.get("error"):
            raise KrakenApiError(f"Kraken API error for params={params}: {payload['error']}")
        return payload["result"]

    @staticmethod
    def _data_key(result: dict) -> str:
        # The result dict has one real data key (the pair) plus "last"
        # for /OHLC, or just the pair alone for /Depth.
        return next(k for k in result if k != "last")

    async def get_ohlc(self, pair: str, interval_minutes: int) -> list[Candle]:
        if interval_minutes not in SUPPORTED_INTERVALS_MINUTES:
            raise ValueError(f"Kraken does not support interval={interval_minutes} minutes")

        result = await self._get("/OHLC", {"pair": pair, "interval": interval_minutes})
        rows = result[self._data_key(result)]

        candles: list[Candle] = []
        for i, row in enumerate(rows):
            ts_epoch, open_, high, low, close, vwap, volume, count = row
            candles.append(
                Candle(
                    ts=datetime.fromtimestamp(ts_epoch, tz=UTC),
                    open=Decimal(open_),
                    high=Decimal(high),
                    low=Decimal(low),
                    close=Decimal(close),
                    volume=Decimal(volume),
                    vwap=Decimal(vwap) if vwap else None,
                    trade_count=int(count),
                    # Kraken documents the last row as the still-forming
                    # current candle; everything before it is committed.
                    is_final=(i < len(rows) - 1),
                )
            )
        return candles

    async def get_order_book(self, pair: str, count: int) -> OrderBookSnapshot:
        result = await self._get("/Depth", {"pair": pair, "count": count})
        book = result[self._data_key(result)]
        # Kraken returns bids best-first (descending) and asks best-first
        # (ascending) already — no re-sorting needed.
        bids = [(Decimal(price), Decimal(volume)) for price, volume, _ts in book["bids"]]
        asks = [(Decimal(price), Decimal(volume)) for price, volume, _ts in book["asks"]]
        return OrderBookSnapshot(bids=bids, asks=asks)
