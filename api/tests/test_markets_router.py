"""Regression coverage for the two data-accuracy fixes in
app/routers/markets.py's _summarize(): `ingested_at` must be a genuinely
different value from `as_of` (candle calendar-day vs. actual last-write
time), and `volume_24h` must pass through Kraken's raw base-asset units
unconverted (it is not USD notional, see docs/data-sources.md)."""

from datetime import datetime, timedelta
from types import SimpleNamespace

from app.routers.markets import _summarize


def _candle_row(**overrides):
    base = dict(
        ts=datetime(2026, 12, 11, 0, 0, 0),
        open=100.0,
        high=110.0,
        low=90.0,
        close=105.0,
        volume=1234.5,
        updated_at=datetime(2026, 12, 11, 3, 30, 0),
        is_demo=False,
    )
    base.update(overrides)
    return SimpleNamespace(**base)


def test_ingested_at_is_distinct_from_as_of_candle_date():
    today = _candle_row(
        ts=datetime(2026, 12, 11, 0, 0, 0),
        updated_at=datetime(2026, 12, 11, 3, 30, 0),
    )

    summary = _summarize("BTC-USD", "Bitcoin", [today])

    assert summary.as_of == datetime(2026, 12, 11, 0, 0, 0)
    assert summary.ingested_at == datetime(2026, 12, 11, 3, 30, 0)
    assert summary.as_of != summary.ingested_at


def test_volume_24h_passes_through_raw_base_asset_units_unconverted():
    today = _candle_row(close=46692.8, volume=1015.37070365)

    summary = _summarize("BTC-USD", "Bitcoin", [today])

    # Must stay the raw Kraken `volume` figure (base-asset units) — not
    # multiplied by price into a fabricated USD notional.
    assert summary.volume_24h == 1015.37070365
    assert summary.volume_24h != 1015.37070365 * 46692.8


def test_ingested_at_tracks_the_most_recent_write_not_the_candle_period():
    long_after_candle_open = _candle_row(
        ts=datetime(2026, 12, 11, 0, 0, 0),
        updated_at=datetime(2026, 12, 11, 0, 0, 0) + timedelta(hours=23, minutes=59),
    )

    summary = _summarize("ETH-USD", "Ethereum", [long_after_candle_open])

    assert summary.ingested_at - summary.as_of == timedelta(hours=23, minutes=59)
