"""Fetch-normalize-upsert pipeline for OHLCV candles.

Phase 1 ingests the daily ('1440') interval only. Kraken keeps updating
today's candle in place as trades happen, so polling this single
interval already yields a continuously-updating "current price" without
needing a second finer-grained poll — finer intervals arrive in Phase 2
when the real candlestick chart needs them. See docs/architecture.md.
"""

import logging
import time
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.queries import get_active_mappings
from app.db.tables import (
    data_fetch_log,
    ingestion_coverage,
    ohlcv,
    providers,
)
from app.ingestion.retry import retry_async, summarize_fetch_error
from app.providers.base import Candle, MarketDataProvider

logger = logging.getLogger(__name__)

INTERVAL_LABEL = "1440"
INTERVAL_MINUTES = 1440
INTERVAL_SECONDS = INTERVAL_MINUTES * 60


async def ingest_provider(engine: AsyncEngine, provider: MarketDataProvider) -> dict:
    """Ingest every active asset mapped to this provider. Returns a summary dict
    suitable for logging or surfacing on a health endpoint."""
    async with engine.begin() as conn:
        provider_row = (
            await conn.execute(select(providers.c.id).where(providers.c.code == provider.code))
        ).first()
        if provider_row is None:
            raise RuntimeError(f"provider '{provider.code}' is not seeded in the providers table")
        provider_id = provider_row.id

        mappings = await get_active_mappings(conn, provider_id)

    results = [
        await _ingest_one_asset(engine, provider, provider_id, m.asset_id, m.provider_pair)
        for m in mappings
    ]
    return {"provider": provider.code, "assets": results}


async def _ingest_one_asset(
    engine: AsyncEngine,
    provider: MarketDataProvider,
    provider_id: int,
    asset_id: int,
    provider_pair: str,
) -> dict:
    started = time.monotonic()
    status = "ok"
    error_message = None
    candles: list[Candle] = []

    try:
        candles = await retry_async(lambda: provider.get_ohlc(provider_pair, INTERVAL_MINUTES))
    except Exception as exc:  # noqa: BLE001 — recorded in data_fetch_log, not swallowed
        status = "error"
        logger.warning("OHLC fetch failed for %s: %s", provider_pair, summarize_fetch_error(exc))
        error_message = summarize_fetch_error(exc)

    latency_ms = int((time.monotonic() - started) * 1000)
    rows_upserted = 0

    if candles:
        rows_upserted = await _upsert_candles(engine, asset_id, provider_id, candles)
        await _refresh_coverage(engine, asset_id, provider_id)

    await _log_fetch(
        engine,
        provider_id=provider_id,
        pair=provider_pair,
        rows_fetched=len(candles),
        rows_upserted=rows_upserted,
        status=status,
        error=error_message,
        latency_ms=latency_ms,
    )

    return {
        "pair": provider_pair,
        "status": status,
        "rows_fetched": len(candles),
        "rows_upserted": rows_upserted,
        "error": error_message,
    }


async def _upsert_candles(
    engine: AsyncEngine, asset_id: int, provider_id: int, candles: list[Candle]
) -> int:
    if not candles:
        return 0
    # A multi-row ON CONFLICT cannot update a key twice. Preserve last-write wins.
    fields = ("open", "high", "low", "close", "volume", "vwap", "trade_count", "is_final")
    rows = [
        dict(
            asset_id=asset_id,
            provider_id=provider_id,
            interval=INTERVAL_LABEL,
            ts=c.ts,
            **{field: getattr(c, field) for field in fields},
        )
        for c in {c.ts: c for c in candles}.values()
    ]
    async with engine.begin() as conn:
        # 12 binds per row. One statement for Kraken's daily window.
        for start in range(0, len(rows), 1000):
            stmt = pg_insert(ohlcv).values(rows[start : start + 1000])
            await conn.execute(
                stmt.on_conflict_do_update(
                    index_elements=["asset_id", "provider_id", "interval", "ts"],
                    set_={field: stmt.excluded[field] for field in fields},
                )
            )
    return len(candles)


async def _refresh_coverage(engine: AsyncEngine, asset_id: int, provider_id: int) -> None:
    async with engine.begin() as conn:
        row = (
            await conn.execute(
                select(
                    func.min(ohlcv.c.ts).label("earliest_ts"),
                    func.max(ohlcv.c.ts).label("latest_ts"),
                    func.count().label("actual_candle_count"),
                ).where(
                    (ohlcv.c.asset_id == asset_id)
                    & (ohlcv.c.provider_id == provider_id)
                    & (ohlcv.c.interval == INTERVAL_LABEL)
                )
            )
        ).one()

        expected = None
        gap_count = 0
        if row.earliest_ts and row.latest_ts and row.actual_candle_count:
            span_seconds = (row.latest_ts - row.earliest_ts).total_seconds()
            expected = int(span_seconds // INTERVAL_SECONDS) + 1
            gap_count = max(expected - row.actual_candle_count, 0)

        checked_at = datetime.now(UTC)
        values = {
            "earliest_ts": row.earliest_ts,
            "latest_ts": row.latest_ts,
            "expected_candle_count": expected,
            "actual_candle_count": row.actual_candle_count,
            "gap_count": gap_count,
            "last_checked_at": checked_at,
        }
        stmt = (
            pg_insert(ingestion_coverage)
            .values(asset_id=asset_id, provider_id=provider_id, interval=INTERVAL_LABEL, **values)
            .on_conflict_do_update(
                index_elements=["asset_id", "provider_id", "interval"],
                set_=values,
            )
        )
        await conn.execute(stmt)


async def _log_fetch(
    engine: AsyncEngine,
    *,
    provider_id: int,
    pair: str,
    rows_fetched: int,
    rows_upserted: int,
    status: str,
    error: str | None,
    latency_ms: int,
) -> None:
    async with engine.begin() as conn:
        await conn.execute(
            data_fetch_log.insert().values(
                provider_id=provider_id,
                endpoint="/OHLC",
                pair=pair,
                interval=INTERVAL_LABEL,
                run_type="live_poll",
                rows_fetched=rows_fetched,
                rows_upserted=rows_upserted,
                status=status,
                error=error,
                latency_ms=latency_ms,
                fetched_at=datetime.now(UTC),
            )
        )
