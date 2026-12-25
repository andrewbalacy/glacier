"""Opt-in PostgreSQL checks in a disposable schema on the private local socket."""

import os
from unittest.mock import AsyncMock
from uuid import uuid4

import asyncpg
import pytest
from sqlalchemy.ext.asyncio import create_async_engine

from app.db.queries import get_asset_by_symbol
from app.ingestion import depth, ohlcv
from app.providers.kraken import KrakenProvider
from app.routers.health import ingestion_health
from local_dev import DATABASE, PORT, ROOT, SOCKET, USER, connect

pytestmark = pytest.mark.skipif(
    os.getenv("GLACIER_LOCAL_TESTS") != "1", reason="requires the private local PostgreSQL cluster"
)


async def test_registration_and_disable(monkeypatch):
    conn = await connect()
    schema = "test_" + uuid4().hex
    await conn.execute(f"create schema {schema}")
    engine = create_async_engine(
        "postgresql+asyncpg:///",
        connect_args=dict(
            host=str(SOCKET),
            port=PORT,
            database=DATABASE,
            user=USER,
            server_settings={"search_path": schema},
        ),
    )
    try:
        await conn.execute(f"set search_path to {schema}")
        initial, books, sol = [
            file.read_text() for file in sorted((ROOT / "supabase/migrations").glob("*.sql"))[:3]
        ]
        await conn.execute(initial)
        await conn.execute(books)
        await conn.execute("alter table assets alter column id restart with 41")
        await conn.execute(sol)
        await conn.execute(sol)
        assert await conn.fetchval("select count(*) from asset_provider_mappings") == 3
        assert await conn.fetchval("select id from assets where symbol='SOL-USD'") == 41
        await conn.execute("""
            insert into ingestion_coverage
                (asset_id,provider_id,interval,actual_candle_count,gap_count)
            select asset_id,provider_id,'1440',0,0 from asset_provider_mappings
        """)
        health = await ingestion_health(engine)
        assert {r["asset_id"]: r["symbol"] for r in health["coverage"]}[41] == "SOL-USD"
        assert all(r["stale"] for r in health["coverage"])
        await conn.execute("update assets set is_active=false where id=41")
        await conn.execute(sol)
        async with engine.connect() as db:
            assert await get_asset_by_symbol(db, "SOL-USD") is None
        health = await ingestion_health(engine)
        assert health["active_symbols"] == ["BTC-USD", "ETH-USD"]
        assert len(health["coverage"]) == 2
        for module, ingest in [(ohlcv, ohlcv.ingest_provider), (depth, depth.ingest_order_book)]:
            fetch = AsyncMock()
            monkeypatch.setattr(module, "_ingest_one_asset", fetch)
            await ingest(engine, KrakenProvider())
            assert [call.args[-1] for call in fetch.await_args_list] == ["XBTUSD", "ETHUSD"]
        await conn.execute("update asset_provider_mappings set asset_id=1 where asset_id=41")
        with pytest.raises(asyncpg.RaiseError, match="Conflicting"):
            await conn.execute(sol)
        await conn.execute("rollback")
        assert await conn.fetchval("select count(*) from asset_provider_mappings") == 3
        assert await conn.fetchval(
            "select bool_and(rowsecurity) from pg_tables where schemaname=$1", schema
        )
        assert await conn.fetchval(
            "select bool_and(cmd='SELECT') from pg_policies where schemaname=$1", schema
        )
        # Force RLS to do the work, even with table-level write privileges.
        role = "reader_" + uuid4().hex
        await conn.execute("begin")
        await conn.execute(f"create role {role} nologin nobypassrls")
        await conn.execute(f"grant usage on schema {schema} to {role}")
        await conn.execute(
            f"grant select, update, delete on all tables in schema {schema} to {role}"
        )
        await conn.execute(f"set local role {role}")
        assert await conn.fetchval("select count(*) from assets") == 3
        assert await conn.execute("update assets set is_active=true") == "UPDATE 0"
        assert await conn.execute("delete from assets") == "DELETE 0"
        await conn.execute("rollback")
    finally:
        await engine.dispose()
        if conn.is_in_transaction():
            await conn.execute("rollback")
        await conn.execute(f"drop schema {schema} cascade")
        await conn.close()


async def test_batched_candles_and_rollback():
    from dataclasses import replace
    from datetime import UTC, datetime, timedelta
    from decimal import Decimal

    from sqlalchemy import event
    from sqlalchemy.exc import IntegrityError

    from app.providers.base import Candle

    conn = await connect()
    schema = "batch_" + uuid4().hex
    engine = create_async_engine(
        "postgresql+asyncpg:///",
        connect_args=dict(
            host=str(SOCKET),
            port=PORT,
            database=DATABASE,
            user=USER,
            server_settings={"search_path": schema},
        ),
    )
    calls = []

    @event.listens_for(engine.sync_engine, "before_cursor_execute")
    def observe(conn, cursor, statement, parameters, context, executemany):
        if statement.startswith("INSERT INTO ohlcv"):
            calls.append(1)

    try:
        await conn.execute(f"create schema {schema};set search_path to {schema}")
        await conn.execute((ROOT / "supabase/migrations/0001_init.sql").read_text())
        first = datetime(2020, 1, 1, tzinfo=UTC)
        pid = await conn.fetchval("select id from providers where code='kraken'")
        base = Candle(first, *([Decimal("12.345678901")] * 5), None, None, False)
        rows = [replace(base, ts=first + timedelta(days=i)) for i in range(721)]
        write = ohlcv._upsert_candles
        assert await write(engine, 1, pid, []) == 0
        assert await write(engine, 1, pid, rows) == 721
        assert len(calls) == 1
        updated = replace(base, close=Decimal("13.56789"), is_final=True, trade_count=7)
        assert await write(engine, 1, pid, [base, updated]) == 2
        assert tuple(
            await conn.fetchrow("select close,is_final,trade_count from ohlcv where ts=$1", first)
        ) == (updated.close, True, 7)
        invalid = [replace(base, ts=first + timedelta(days=i)) for i in range(1001)]
        invalid[-1] = replace(invalid[-1], close=None)
        with pytest.raises(IntegrityError):
            await write(engine, 1, pid, invalid)
        assert await conn.fetchval("select count(*) from ohlcv") == 721
        assert await conn.fetchval("select close from ohlcv where ts=$1", first) == updated.close
    finally:
        await engine.dispose()
        await conn.execute(f"drop schema if exists {schema} cascade")
        await conn.close()
