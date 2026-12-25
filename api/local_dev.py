"""Local-only entry point. Never accept a DSN from the caller or a dotenv file."""

import asyncio
import fcntl
import os
import pwd
import sys
import time
from pathlib import Path
from urllib.parse import urlencode

import asyncpg

ROOT = Path(__file__).resolve().parents[1]
SOCKET = ROOT / ".glacier-local"
PORT = 55432
USER = pwd.getpwuid(os.getuid()).pw_name
DATABASE = "glacier_dev"


async def connect(database=DATABASE):
    conn = await asyncpg.connect(host=str(SOCKET), port=PORT, user=USER, database=database)
    if (
        await conn.fetchval("show listen_addresses") != ""
        or Path(await conn.fetchval("show data_directory")).resolve() != SOCKET / "data"
    ):
        await conn.close()
        raise RuntimeError("Expected private socket-only Glacier cluster")
    return conn


async def migrate():
    conn = await connect("postgres")
    try:
        if not await conn.fetchval("select 1 from pg_database where datname=$1", DATABASE):
            await conn.execute("create database glacier_dev")
    finally:
        await conn.close()
    conn = await connect()
    try:
        for file in sorted((ROOT / "supabase/migrations").glob("*.sql")):
            table = {"0001": "assets", "0002": "order_book_snapshots"}.get(file.name[:4])
            if table and await conn.fetchval("select to_regclass($1)", table):
                continue
            if file.name[:4] not in {"0001", "0002", "0003"}:
                raise RuntimeError("Review new migrations before applying locally")
            await conn.execute(file.read_text())
            print("Applied", file.name)
    finally:
        await conn.close()


async def run(action):
    if action == "migrate":
        return await migrate()
    conn = await connect()
    try:
        if action == "backfill":
            from app.db.engine import get_engine
            from app.ingestion.scheduler import run_ingestion_once

            started = time.monotonic()
            result = await run_ingestion_once()
            await get_engine().dispose()
            if not result:
                raise RuntimeError("Local ingestion skipped or failed")
            print("Cycle seconds", round(time.monotonic() - started, 2))
            for feed in ("ohlcv", "depth"):
                print(feed, [(r["pair"], r["status"]) for r in result[feed]["assets"]])
        print(await conn.fetchrow("""
            select pg_size_pretty(pg_database_size(current_database())) as size,
            (select count(*) from pg_stat_activity where datname=current_database()) as sessions,
            pg_size_pretty(pg_total_relation_size('ohlcv')) as candles,
            pg_size_pretty(pg_total_relation_size('order_book_snapshots')) as books
        """))
        for row in await conn.fetch("""
            select symbol, is_active, actual_candle_count, gap_count,
            (select count(*) from order_book_snapshots where asset_id=a.id) as snapshots
            from assets a left join ingestion_coverage c on a.id=c.asset_id order by symbol
        """):
            print(row)
        print(
            "Recent writes",
            await conn.fetch("""
            select pair, status, rows_upserted from data_fetch_log order by id desc limit 6
        """),
        )
    finally:
        await conn.close()


async def preflight():
    conn = await connect()
    await conn.close()


if __name__ == "__main__":
    if SOCKET.is_symlink() or SOCKET.stat().st_mode & 0o077 or (SOCKET / ".env").exists():
        raise SystemExit("Private local directory required")
    os.chdir(SOCKET)
    os.environ.clear()
    os.environ.update(
        PATH="/usr/bin:/bin",
        HOME=str(SOCKET),
        ENVIRONMENT="isolated-local",
        DATABASE_URL=f"postgresql+asyncpg://{USER}@/"
        + DATABASE
        + "?"
        + urlencode({"host": str(SOCKET), "port": PORT}),
        OPENBLAS_NUM_THREADS="1",
    )
    action = sys.argv[1]
    if action in {"serve", "backfill", "migrate"}:
        lock = (SOCKET / "worker.lock").open("a")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("Stop the existing local worker before starting another") from None
    if action == "serve":
        import uvicorn

        asyncio.run(preflight())  # check isolation before starting the scheduler
        uvicorn.run(
            "app.main:app",
            host="127.0.0.1",
            port=8001,
            workers=1,
            proxy_headers=False,
            access_log=False,
            server_header=False,
        )
    elif action in ("backfill", "migrate", "status"):
        asyncio.run(run(action))
    else:
        raise SystemExit("Choose migrate, backfill, status or serve")
