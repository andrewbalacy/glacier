# Data Sources

## Kraken Public REST API

Base URL: `https://api.kraken.com/0/public/`. No API key required for any endpoint used here.

| Endpoint | Used for | Phase | Notes |
|---|---|---|---|
| `/OHLC` | Candlestick data (BTC-USD, ETH-USD, SOL-USD) | 1 | Returns at most ~720 recent candles per call — insufficient alone for deep history; a separate historical backfill source will be evaluated if/when backtesting (post-MVP) is built. |
| `/Depth` | Order book snapshots → liquidity imbalance, bid-ask spread, liquidity zone detection | 2 | Polled periodically, not streamed, for the MVP. |

Provider access is abstracted behind `MarketDataProvider` (`api/app/providers/`) so a second exchange (e.g. Coinbase) can be added later without touching call sites — see `docs/architecture.md`.

## Known limitation: "Day" stats are UTC-calendar-day, not trailing 24h

`/markets` computes "Day Change/High/Low/Volume" from the two most recent **daily** candles (today's in-progress UTC candle vs. yesterday's closed one). This was originally labeled "24h" in the UI, which is only accurate at 23:59 UTC — at 00:01 UTC the same calculation compares against a window just over a minute wide. Since only daily-interval candles are ingested (no intraday granularity), there's no data to compute a true rolling trailing-24h figure without fabricating precision we don't have. The fix applied: relabeled to "Day Change/High/Low/Volume" with an explicit "since 00:00 UTC" note everywhere it's displayed, so the stated window matches what's actually computed. A true rolling 24h window would require ingesting an intraday interval (e.g. hourly) — not in current scope.

## Known limitation (fixed 2026-12-11): Day Volume was labeled as USD, but Kraken's `volume` field is base-asset units

`/OHLC`'s `volume` field is the size traded in the base asset (BTC for BTC-USD, ETH for ETH-USD, SOL for SOL-USD), not USD notional — Kraken does not return a USD-denominated volume figure for this endpoint. The frontend previously formatted `volume_24h` with `formatCompactUsd` (a `$` prefix), implying a dollar figure that was never computed. Fixed by formatting as a plain compact number suffixed with the base asset symbol (e.g. "1.2K BTC") instead of fabricating a USD conversion. Kraken's OHLC response also includes `vwap` (volume-weighted average price), which is stored in `ohlcv.vwap` but not currently exposed via the API/UI — computing true USD notional (`volume × vwap`) is possible from already-ingested data if a future pass wants that figure, but was out of scope for this fix (relabel only).

## Known limitation (fixed 2026-12-11): asset "Data As Of" conflated candle date with ingestion time

`AssetSummary.as_of` is the daily candle's `ts` (the UTC calendar-day boundary the candle covers), which only changes once every 24 hours — but the UI labeled it "reflects the most recent successful ingestion," which runs every 60 seconds. Fixed by adding `ingested_at` (the row's `updated_at`, refreshed by the ingestion upsert trigger on every write) to `AssetSummary`, and splitting the single stat tile into "Candle Date" (`as_of`) and "Last Ingested" (`ingested_at`) so the two genuinely different timestamps are no longer presented as one value.

## Attribution & transparency

Each fetch records provider, time and outcome. Demo rows must never be presented as live.

## Daily analysis

Kraken pairs are XBTUSD, ETHUSD and SOLUSD. The stored daily interval is the text value `1440`. Each analytics request loads up to 720 recent candles, oldest first for computation, including today's provisional candle. RSI uses 14 periods with Wilder smoothing. All indicator series are trimmed after computation. Regime and pivots use the same full input. A refresh spanning an ingestion can change readings. A chart range change alone cannot.
