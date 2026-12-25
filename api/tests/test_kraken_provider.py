from decimal import Decimal

import httpx
import pytest

from app.providers.kraken import KrakenApiError, KrakenProvider

SAMPLE_PAYLOAD = {
    "error": [],
    "result": {
        "XXBTZUSD": [
            [1735603200, "95000.0", "96000.0", "94500.0", "95500.0", "95200.0", "120.5", 4200],
            [1735689600, "95500.0", "97000.0", "95000.0", "96800.0", "96100.0", "80.1", 3100],
        ],
        "last": 1735689600,
    },
}


def _client_with(payload: dict, status_code: int = 200) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json=payload)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_parses_candles_and_marks_last_as_not_final():
    provider = KrakenProvider(client=_client_with(SAMPLE_PAYLOAD))

    candles = await provider.get_ohlc("XBTUSD", 1440)

    assert len(candles) == 2
    assert candles[0].is_final is True
    assert candles[1].is_final is False
    assert candles[0].close == 95500
    assert candles[1].trade_count == 3100


@pytest.mark.asyncio
async def test_raises_on_kraken_error_payload():
    provider = KrakenProvider(
        client=_client_with({"error": ["EQuery:Unknown asset pair"], "result": {}})
    )

    with pytest.raises(KrakenApiError):
        await provider.get_ohlc("BOGUSPAIR", 1440)


@pytest.mark.asyncio
async def test_rejects_unsupported_interval():
    provider = KrakenProvider(client=_client_with(SAMPLE_PAYLOAD))

    with pytest.raises(ValueError):
        await provider.get_ohlc("XBTUSD", 7)


DEPTH_PAYLOAD = {
    "error": [],
    "result": {
        "XXBTZUSD": {
            "asks": [["95600.0", "0.5", 1735689601], ["95601.0", "0.2", 1735689602]],
            "bids": [["95599.0", "0.3", 1735689601], ["95598.0", "0.4", 1735689602]],
        }
    },
}


@pytest.mark.asyncio
async def test_parses_order_book_preserving_kraken_ordering():
    provider = KrakenProvider(client=_client_with(DEPTH_PAYLOAD))

    book = await provider.get_order_book("XBTUSD", 10)

    assert book.bids[0] == (Decimal("95599.0"), Decimal("0.3"))
    assert book.asks[0] == (Decimal("95600.0"), Decimal("0.5"))
    assert len(book.bids) == 2
    assert len(book.asks) == 2
