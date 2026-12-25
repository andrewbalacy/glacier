import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncEngine

from app.analytics.indicators import atr, bollinger_bands, ema, macd, ohlcv_to_frame, rsi, sma
from app.analytics.regime import classify_regime
from app.analytics.support_resistance import detect_pivots
from app.db.engine import require_engine
from app.db.queries import get_asset_by_symbol, get_latest_candles, get_provider_id
from app.schemas.analytics import (
    AnalyticsOut,
    IndicatorSeries,
    RegimeOut,
    SupportResistanceLevelOut,
)

router = APIRouter(tags=["analytics"])

INTERVAL = "1440"
PRIMARY_PROVIDER = "kraken"
HISTORY = 720


def _clean(values) -> list[float | None]:
    return [None if pd.isna(v) else float(v) for v in values]


@router.get("/analytics", response_model=AnalyticsOut)
async def get_analytics(
    symbol: str,
    limit: int = Query(default=180, ge=30, le=720),
    engine: AsyncEngine = Depends(require_engine),
) -> AnalyticsOut:
    async with engine.connect() as conn:
        provider_id = await get_provider_id(conn, PRIMARY_PROVIDER)
        asset = await get_asset_by_symbol(conn, symbol)
        if asset is None or provider_id is None:
            raise HTTPException(status_code=404, detail=f"Unknown asset '{symbol}'")

        rows = await get_latest_candles(conn, asset.id, provider_id, INTERVAL, limit=HISTORY)

    if not rows:
        raise HTTPException(status_code=404, detail=f"No candle data ingested yet for '{symbol}'")

    candles = [
        {
            "ts": r.ts,
            "open": r.open,
            "high": r.high,
            "low": r.low,
            "close": r.close,
            "volume": r.volume,
        }
        for r in reversed(rows)  # oldest-first for analytics
    ]
    df = ohlcv_to_frame(candles)

    macd_line, macd_signal, macd_hist = macd(df["close"])
    bb_upper, bb_middle, bb_lower = bollinger_bands(df["close"])

    # Only trim after computing on the same history, including the forming UTC candle.
    def visible(series: pd.Series) -> list[float | None]:
        return _clean(series.iloc[-limit:])

    indicators = IndicatorSeries(
        ts=list(df.index[-limit:].to_pydatetime()),
        sma_20=visible(sma(df["close"], 20)),
        ema_12=visible(ema(df["close"], 12)),
        ema_26=visible(ema(df["close"], 26)),
        rsi_14=visible(rsi(df["close"], 14)),
        macd_line=visible(macd_line),
        macd_signal=visible(macd_signal),
        macd_hist=visible(macd_hist),
        bb_upper=visible(bb_upper),
        bb_middle=visible(bb_middle),
        bb_lower=visible(bb_lower),
        atr_14=visible(atr(df["high"], df["low"], df["close"], 14)),
    )

    levels = detect_pivots(df)
    regime = classify_regime(df)

    return AnalyticsOut(
        symbol=asset.symbol,
        indicators=indicators,
        support_resistance=[
            SupportResistanceLevelOut(
                price=lvl.price, kind=lvl.kind, strength=lvl.strength, ts=lvl.ts.to_pydatetime()
            )
            for lvl in levels
        ],
        regime=RegimeOut(regime=regime.regime, confidence=regime.confidence, method=regime.method),
        as_of=df.index[-1].to_pydatetime(),
    )
