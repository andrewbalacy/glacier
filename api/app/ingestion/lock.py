"""Single-writer guarantee for ingestion (refinement 8).

An UPDATE ... WHERE ... is atomic in Postgres, so "try to flip
locked=false to locked=true" doubles as the mutex itself — no separate
SELECT-then-UPDATE race is possible. A stale lock (heartbeat older than
STALE_AFTER) is treated as abandoned by a crashed instance and can be
taken over, so one dead process can't wedge ingestion forever.
"""

from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.tables import ingestion_lock

STALE_AFTER = timedelta(minutes=5)


class LockNotAcquired(Exception):
    pass


@asynccontextmanager
async def ingestion_lock_guard(engine: AsyncEngine, owner: str):
    now = datetime.now(UTC)
    stale_before = now - STALE_AFTER

    async with engine.begin() as conn:
        result = await conn.execute(
            update(ingestion_lock)
            .where(ingestion_lock.c.id.is_(True))
            .where(
                (ingestion_lock.c.locked.is_(False))
                | (ingestion_lock.c.heartbeat_at < stale_before)
            )
            .values(locked=True, locked_by=owner, locked_at=now, heartbeat_at=now)
        )
        acquired = result.rowcount == 1

    if not acquired:
        raise LockNotAcquired("ingestion lock is already held by another instance")

    try:
        yield
    finally:
        async with engine.begin() as conn:
            await conn.execute(
                update(ingestion_lock)
                .where(ingestion_lock.c.id.is_(True))
                .values(locked=False, heartbeat_at=datetime.now(UTC))
            )
