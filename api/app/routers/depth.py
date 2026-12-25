from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncEngine

from app.analytics.liquidity import detect_liquidity_zones
from app.db.engine import require_engine
from app.db.queries import (
    get_asset_by_symbol,
    get_latest_order_book_snapshot,
    get_order_book_history,
    get_provider_id,
)
from app.schemas.depth import DepthLevel, DepthOut, LiquidityZoneOut, SpreadHistoryPoint

router = APIRouter(tags=["depth"])

PRIMARY_PROVIDER = "kraken"
LEVELS_RETURNED = 20


def _decode_levels(raw: list[list[str]]) -> list[tuple[Decimal, Decimal]]:
    return [(Decimal(price), Decimal(volume)) for price, volume in raw]


@router.get("/depth", response_model=DepthOut)
async def get_depth(symbol: str, engine: AsyncEngine = Depends(require_engine)) -> DepthOut:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        asset = await get_asset_by_symbol(conn, symbol)
        if asset is None or provider_id is None:
            raise HTTPException(status_code=404, detail=f"Unknown asset '{symbol}'")

        snapshot = await get_latest_order_book_snapshot(conn, asset.id, provider_id)
        if snapshot is None:
            raise HTTPException(
                status_code=404, detail=f"No depth data ingested yet for '{symbol}'"
            )

    bids = _decode_levels(snapshot.bids)
    asks = _decode_levels(snapshot.asks)
    mid_price = Decimal(str(snapshot.mid_price))

    zones = detect_liquidity_zones(bids, side="bid", mid_price=mid_price) + detect_liquidity_zones(
        asks, side="ask", mid_price=mid_price
    )

    return DepthOut(
        symbol=asset.symbol,
        best_bid=float(snapshot.best_bid),
        best_ask=float(snapshot.best_ask),
        mid_price=float(snapshot.mid_price),
        spread=float(snapshot.spread),
        spread_bps=float(snapshot.spread_bps),
        bid_depth_usd=float(snapshot.bid_depth_usd),
        ask_depth_usd=float(snapshot.ask_depth_usd),
        imbalance=float(snapshot.imbalance),
        bids=[DepthLevel(price=float(p), volume=float(v)) for p, v in bids[:LEVELS_RETURNED]],
        asks=[DepthLevel(price=float(p), volume=float(v)) for p, v in asks[:LEVELS_RETURNED]],
        zones=[
            LiquidityZoneOut(
                price_low=float(z.price_low),
                price_high=float(z.price_high),
                volume=float(z.volume),
                side=z.side,
            )
            for z in zones
        ],
        as_of=snapshot.ts,
    )


@router.get("/depth/history", response_model=list[SpreadHistoryPoint])
async def get_depth_history(
    symbol: str,
    limit: int = Query(default=50, ge=1, le=500),
    engine: AsyncEngine = Depends(require_engine),
) -> list[SpreadHistoryPoint]:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        asset = await get_asset_by_symbol(conn, symbol)
        if asset is None or provider_id is None:
            raise HTTPException(status_code=404, detail=f"Unknown asset '{symbol}'")

        rows = await get_order_book_history(conn, asset.id, provider_id, limit)

    return [
        SpreadHistoryPoint(ts=r.ts, spread_bps=float(r.spread_bps), imbalance=float(r.imbalance))
        for r in reversed(rows)
    ]
