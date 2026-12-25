from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncEngine

from app.config import get_settings
from app.db.engine import require_engine
from app.db.queries import get_active_mappings, get_provider_id
from app.db.tables import assets, data_fetch_log, ingestion_coverage, ingestion_lock

router = APIRouter(tags=["health"])

# A fetch cycle that hasn't succeeded in this many multiples of the
# configured poll interval is considered stale — tolerates a couple of
# missed/retried cycles without flagging transient blips as an outage.
STALE_THRESHOLD_MULTIPLIER = 5


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/health/ingestion")
async def ingestion_health(engine: AsyncEngine = Depends(require_engine)) -> dict:
    settings = get_settings()

    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, "kraken")
        active = await get_active_mappings(conn, provider_id) if provider_id else []
        lock_row = (await conn.execute(select(ingestion_lock))).first()
        coverage_rows = (
            await conn.execute(
                select(ingestion_coverage, assets.c.symbol)
                .join(assets, assets.c.id == ingestion_coverage.c.asset_id)
                .where(
                    ingestion_coverage.c.asset_id.in_([m.asset_id for m in active]),
                    ingestion_coverage.c.provider_id == provider_id,
                    ingestion_coverage.c.interval == "1440",
                )
                .order_by(assets.c.symbol)
            )
        ).all()
        recent_fetches = (
            await conn.execute(
                select(data_fetch_log)
                .where(
                    data_fetch_log.c.provider_id == provider_id,
                    data_fetch_log.c.pair.in_([m.provider_pair for m in active]),
                )
                .order_by(data_fetch_log.c.fetched_at.desc())
                .limit(10)
            )
        ).all()
        last_successful_fetch_at = (
            await conn.execute(
                select(func.max(data_fetch_log.c.fetched_at)).where(
                    data_fetch_log.c.status == "ok",
                    data_fetch_log.c.provider_id == provider_id,
                    data_fetch_log.c.pair.in_([m.provider_pair for m in active]),
                )
            )
        ).scalar()

    threshold_seconds = settings.ingestion_poll_seconds * STALE_THRESHOLD_MULTIPLIER
    seconds_since_last_success = (
        (datetime.now(UTC) - last_successful_fetch_at).total_seconds()
        if last_successful_fetch_at
        else None
    )
    is_stale = seconds_since_last_success is None or seconds_since_last_success > threshold_seconds

    return {
        "status": "ok",
        "active_symbols": [m.symbol for m in active],
        "freshness": {
            "last_successful_fetch_at": last_successful_fetch_at,
            "seconds_since_last_success": seconds_since_last_success,
            "stale": is_stale,
            "stale_threshold_seconds": threshold_seconds,
        },
        "lock": {
            "locked": lock_row.locked if lock_row else None,
            "locked_by": None,
            "heartbeat_at": lock_row.heartbeat_at if lock_row else None,
        },
        "coverage": [
            {
                "asset_id": r.asset_id,
                "symbol": r.symbol,
                "stale": not r.last_checked_at
                or (datetime.now(UTC) - r.last_checked_at).total_seconds() > threshold_seconds,
                "provider_id": r.provider_id,
                "interval": r.interval,
                "earliest_ts": r.earliest_ts,
                "latest_ts": r.latest_ts,
                "actual_candle_count": r.actual_candle_count,
                "gap_count": r.gap_count,
                "last_checked_at": r.last_checked_at,
            }
            for r in coverage_rows
        ],
        "recent_fetches": [
            {
                "provider_id": r.provider_id,
                "pair": r.pair,
                "status": r.status,
                "rows_fetched": r.rows_fetched,
                "rows_upserted": r.rows_upserted,
                "error": None,
                "latency_ms": r.latency_ms,
                "fetched_at": r.fetched_at,
            }
            for r in recent_fetches
        ],
    }
