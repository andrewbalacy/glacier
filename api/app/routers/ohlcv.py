from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.engine import require_engine
from app.db.queries import get_asset_by_symbol, get_latest_candles, get_provider_id
from app.schemas.market import CandleOut

router = APIRouter(tags=["ohlcv"])

INTERVAL = "1440"
PRIMARY_PROVIDER = "kraken"


@router.get("/ohlcv", response_model=list[CandleOut])
async def get_ohlcv(
    symbol: str,
    limit: int = Query(default=90, ge=1, le=720),
    engine: AsyncEngine = Depends(require_engine),
) -> list[CandleOut]:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        asset = await get_asset_by_symbol(conn, symbol)
        if asset is None or provider_id is None:
            raise HTTPException(status_code=404, detail=f"Unknown asset '{symbol}'")

        rows = await get_latest_candles(conn, asset.id, provider_id, INTERVAL, limit=limit)

    # Rows come back newest-first; charts want oldest-first.
    return [
        CandleOut(
            ts=row.ts,
            open=float(row.open),
            high=float(row.high),
            low=float(row.low),
            close=float(row.close),
            volume=float(row.volume),
            is_final=row.is_final,
        )
        for row in reversed(rows)
    ]
