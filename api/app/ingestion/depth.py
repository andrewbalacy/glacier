"""Fetch-normalize-store pipeline for order book snapshots (Phase 2).

Unlike OHLCV, each poll is a genuinely new point-in-time observation —
there's no natural key to upsert against, so this appends rows and
relies on retention pruning (configurable window) to bound growth
rather than ON CONFLICT upsert. See supabase/migrations/0002_order_book.sql.
"""

import logging
import time
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine

from app.analytics.liquidity import compute_snapshot_metrics
from app.config import get_settings
from app.db.queries import get_active_mappings
from app.db.tables import data_fetch_log, order_book_snapshots, providers
from app.ingestion.retry import retry_async, summarize_fetch_error
from app.providers.base import MarketDataProvider

logger = logging.getLogger(__name__)

DEPTH_COUNT = 100  # order book levels requested per side from Kraken
LEVELS_STORED = 50  # levels persisted per side for depth-chart rendering


async def ingest_order_book(engine: AsyncEngine, provider: MarketDataProvider) -> dict:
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
    pruned = await _prune_old_snapshots(engine)
    return {"provider": provider.code, "assets": results, "pruned": pruned}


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

    try:
        book = await retry_async(lambda: provider.get_order_book(provider_pair, DEPTH_COUNT))
        metrics = compute_snapshot_metrics(book.bids, book.asks)
    except Exception as exc:  # noqa: BLE001 — recorded in data_fetch_log, not swallowed
        status = "error"
        logger.warning("Depth fetch failed for %s: %s", provider_pair, summarize_fetch_error(exc))
        error_message = summarize_fetch_error(exc)
        book = None
        metrics = None

    latency_ms = int((time.monotonic() - started) * 1000)
    rows_upserted = 0
    if book is not None and metrics is not None:
        async with engine.begin() as conn:
            await conn.execute(
                order_book_snapshots.insert().values(
                    asset_id=asset_id,
                    provider_id=provider_id,
                    ts=datetime.now(UTC),
                    best_bid=metrics.best_bid,
                    best_ask=metrics.best_ask,
                    mid_price=metrics.mid_price,
                    spread=metrics.spread,
                    spread_bps=metrics.spread_bps,
                    bid_depth_usd=metrics.bid_depth_usd,
                    ask_depth_usd=metrics.ask_depth_usd,
                    imbalance=metrics.imbalance,
                    bids=[[str(p), str(v)] for p, v in book.bids[:LEVELS_STORED]],
                    asks=[[str(p), str(v)] for p, v in book.asks[:LEVELS_STORED]],
                )
            )
        rows_upserted = 1

    await _log_fetch(
        engine,
        provider_id=provider_id,
        pair=provider_pair,
        status=status,
        error=error_message,
        rows=rows_upserted,
        latency_ms=latency_ms,
    )

    return {"pair": provider_pair, "status": status, "error": error_message}


async def _prune_old_snapshots(engine: AsyncEngine) -> int:
    settings = get_settings()
    cutoff = datetime.now(UTC) - timedelta(hours=settings.order_book_retention_hours)
    async with engine.begin() as conn:
        result = await conn.execute(
            delete(order_book_snapshots).where(order_book_snapshots.c.ts < cutoff)
        )
        return result.rowcount or 0


async def _log_fetch(
    engine: AsyncEngine,
    *,
    provider_id: int,
    pair: str,
    status: str,
    error: str | None,
    rows: int,
    latency_ms: int,
) -> None:
    async with engine.begin() as conn:
        await conn.execute(
            data_fetch_log.insert().values(
                provider_id=provider_id,
                endpoint="/Depth",
                pair=pair,
                interval=None,
                run_type="live_poll",
                rows_fetched=rows,
                rows_upserted=rows,
                status=status,
                error=error,
                latency_ms=latency_ms,
                fetched_at=datetime.now(UTC),
            )
        )
