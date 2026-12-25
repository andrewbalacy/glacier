from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.engine import require_engine
from app.db.queries import (
    get_active_assets,
    get_asset_by_symbol,
    get_latest_candles,
    get_provider_id,
)
from app.schemas.market import AssetSummary

router = APIRouter(tags=["markets"])

# Phase 1 ingests the daily interval only — see app/ingestion/ohlcv.py.
INTERVAL = "1440"
PRIMARY_PROVIDER = "kraken"


def _summarize(symbol: str, name: str, candle_rows) -> AssetSummary | None:
    if not candle_rows:
        return None  # not ingested yet — omit rather than fabricate a price

    today = candle_rows[0]
    yesterday = candle_rows[1] if len(candle_rows) > 1 else None
    prev_close = float(yesterday.close) if yesterday else float(today.open)
    price = float(today.close)
    change_abs = price - prev_close
    change_pct = (change_abs / prev_close * 100) if prev_close else 0.0

    return AssetSummary(
        symbol=symbol,
        name=name,
        price=price,
        change_24h=change_abs,
        change_pct_24h=change_pct,
        high_24h=float(today.high),
        low_24h=float(today.low),
        volume_24h=float(today.volume),
        as_of=today.ts,
        ingested_at=today.updated_at,
        is_demo=today.is_demo,
    )


@router.get("/markets", response_model=list[AssetSummary])
async def list_markets(engine: AsyncEngine = Depends(require_engine)) -> list[AssetSummary]:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        if provider_id is None:
            return []

        asset_rows = await get_active_assets(conn)

        summaries = []
        for asset in asset_rows:
            candles = await get_latest_candles(conn, asset.id, provider_id, INTERVAL, limit=2)
            summary = _summarize(asset.symbol, asset.name, candles)
            if summary is not None:
                summaries.append(summary)
        return summaries


@router.get("/markets/{symbol}", response_model=AssetSummary)
async def get_market(symbol: str, engine: AsyncEngine = Depends(require_engine)) -> AssetSummary:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        asset = await get_asset_by_symbol(conn, symbol)
        if asset is None or provider_id is None:
            raise HTTPException(status_code=404, detail=f"Unknown asset '{symbol}'")

        candles = await get_latest_candles(conn, asset.id, provider_id, INTERVAL, limit=2)
        summary = _summarize(asset.symbol, asset.name, candles)
        if summary is None:
            raise HTTPException(status_code=404, detail=f"No data ingested yet for '{symbol}'")
        return summary
