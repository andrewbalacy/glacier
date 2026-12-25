from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import asset_provider_mappings as mappings
from app.db.tables import assets, ohlcv, order_book_snapshots, providers


async def get_provider_id(conn: AsyncConnection, code: str) -> int | None:
    row = (await conn.execute(select(providers.c.id).where(providers.c.code == code))).first()
    return row.id if row else None


async def get_active_mappings(conn: AsyncConnection, provider_id: int):
    return (
        await conn.execute(
            select(mappings.c.asset_id, mappings.c.provider_pair, assets.c.symbol)
            .join(assets, assets.c.id == mappings.c.asset_id)
            .where(mappings.c.provider_id == provider_id, assets.c.is_active.is_(True))
            .order_by(assets.c.symbol)
        )
    ).all()


async def get_active_assets(conn: AsyncConnection):
    return (
        await conn.execute(
            select(assets.c.id, assets.c.symbol, assets.c.name)
            .where(assets.c.is_active.is_(True))
            .order_by(assets.c.symbol)
        )
    ).all()


async def get_asset_by_symbol(conn: AsyncConnection, symbol: str):
    return (
        await conn.execute(
            select(assets.c.id, assets.c.symbol, assets.c.name).where(
                assets.c.symbol == symbol, assets.c.is_active.is_(True)
            )
        )
    ).first()


async def get_latest_candles(
    conn: AsyncConnection, asset_id: int, provider_id: int, interval: str, limit: int
):
    return (
        await conn.execute(
            select(ohlcv)
            .where(
                (ohlcv.c.asset_id == asset_id)
                & (ohlcv.c.provider_id == provider_id)
                & (ohlcv.c.interval == interval)
            )
            .order_by(ohlcv.c.ts.desc())
            .limit(limit)
        )
    ).all()


async def get_latest_order_book_snapshot(conn: AsyncConnection, asset_id: int, provider_id: int):
    return (
        await conn.execute(
            select(order_book_snapshots)
            .where(
                (order_book_snapshots.c.asset_id == asset_id)
                & (order_book_snapshots.c.provider_id == provider_id)
            )
            .order_by(order_book_snapshots.c.ts.desc())
            .limit(1)
        )
    ).first()


async def get_order_book_history(
    conn: AsyncConnection, asset_id: int, provider_id: int, limit: int
):
    return (
        await conn.execute(
            select(
                order_book_snapshots.c.ts,
                order_book_snapshots.c.spread_bps,
                order_book_snapshots.c.imbalance,
            )
            .where(
                (order_book_snapshots.c.asset_id == asset_id)
                & (order_book_snapshots.c.provider_id == provider_id)
            )
            .order_by(order_book_snapshots.c.ts.desc())
            .limit(limit)
        )
    ).all()
