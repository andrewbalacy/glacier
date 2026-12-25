import logging
import time
from datetime import UTC, datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.db.engine import get_engine
from app.ingestion.depth import ingest_order_book
from app.ingestion.lock import LockNotAcquired, ingestion_lock_guard
from app.ingestion.ohlcv import ingest_provider
from app.providers.kraken import KrakenProvider

logger = logging.getLogger(__name__)


async def run_ingestion_once() -> dict | None:
    engine = get_engine()
    provider = KrakenProvider()
    try:
        async with ingestion_lock_guard(engine, owner="api-scheduler"):
            started = time.monotonic()
            ohlcv_summary = await ingest_provider(engine, provider)
            depth_summary = await ingest_order_book(engine, provider)
            summary = {"ohlcv": ohlcv_summary, "depth": depth_summary}
            logger.info("ingestion cycle duration_ms=%d", (time.monotonic() - started) * 1000)
            return summary
    except LockNotAcquired:
        logger.info("ingestion lock held elsewhere — skipping this cycle")
        return None
    except Exception as exc:  # noqa: BLE001 — see note below
        # Unlike the Kraken-fetch calls inside ingest_provider/ingest_order_book
        # (which catch their own exceptions and log only `str(exc)` from an
        # HTTP client with no DB credentials in scope), a failure here comes
        # from the DB write path and could be a driver/connection exception
        # whose message embeds the DSN. Log only the exception type so this
        # never becomes the mechanism for a credential leak into Railway logs
        # — if APScheduler's own default executor logging were left to catch
        # this instead, it logs the full exception via `logger.exception`.
        logger.error("ingestion cycle failed: %s", type(exc).__name__)
        return None


def start_scheduler(poll_seconds: int) -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        run_ingestion_once,
        "interval",
        seconds=poll_seconds,
        next_run_time=datetime.now(UTC),  # run immediately, then every poll_seconds
        id="ohlcv_ingestion",
    )
    scheduler.start()
    return scheduler
