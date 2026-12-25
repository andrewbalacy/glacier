# Glacier

Glacier is a read-only market dashboard for Bitcoin, Ethereum and Solana against USD. It collects public price and order book data from Kraken, stores it in PostgreSQL, computes technical indicators in Python and shows the results in a Next.js interface.

Hosted site: https://glacier-markets.vercel.app

## What it does

- **Markets** compares prices, day moves, spread, RSI and 7, 30 and 90 day performance.
- **Terminal** and pages such as `/asset/SOL-USD` show daily candles, moving averages, Bollinger Bands, RSI, MACD, ATR, support and resistance, a rule-based market regime and order book depth.
- **System** shows whether ingestion is healthy: last successful fetch, coverage, gaps and recent errors.
- **Research** explains how a price travels from Kraken to the screen.

Glacier does not trade, give investment advice or use AI to generate its readings. Every indicator is a documented calculation.

## How it works

```
Kraken public API -> FastAPI scheduler -> PostgreSQL -> FastAPI endpoints -> Next.js server -> browser
```

| Folder | Contents |
|---|---|
| `api/app/ingestion` | Scheduler, retries, database lock, idempotent candle upserts, depth snapshots |
| `api/app/analytics` | Indicators, regime, support and resistance, liquidity, written as pure functions |
| `api/app/routers` | HTTP endpoints |
| `api/tests` | API tests |
| `supabase/migrations` | The database schema as plain SQL |
| `web` | Next.js and TypeScript interface |

Some choices worth a look:

- Real and synthetic candles can't be mixed up. A database trigger sets the demo flag from the data provider, so application code can't get it wrong ([architecture](docs/architecture.md)).
- "Day" figures mean since 00:00 UTC, not the last 24 hours, because only daily candles are stored. The interface says so ([data sources](docs/data-sources.md)).
- When the API can't be reached, pages say the data is unavailable. They never show made-up numbers.
- In production the Next.js server signs each market read and the API rejects unsigned or stale requests.

Decision records are in [docs/adr](docs/adr).

## Run it

See [local development](docs/local-development.md). It runs without any hosted account or key.

Production builds only accept the project's own hosted API address, set in `web/lib/api-client.ts`. Change that line to host your own copy.

## Checks

```sh
cd api && ruff check . && black --check . && python -m pytest -q
cd web && npm run lint && npm test && npm run build && npx tsc --noEmit
```

GitHub Actions runs lint, the API tests, the type check and the web build.

## Limits

- Daily candles only, one exchange and three markets.
- Order books are sampled about once a minute, not streamed.
- Today's candle is still forming, so readings can change between requests.
- Kraken returns about 720 daily candles, which caps the history.

## About this repository

This is a clean copy of Glacier v0.2.0, published without the earlier development history. The interface font here is Figtree.

I set the scope, the data rules and the release checks. Claude Code wrote most of the code.

## Credits

- [Figtree](web/fonts/figtree/LICENSE.txt) and [IBM Plex Mono](web/fonts/ibm-plex-mono/LICENSE.txt), both under the SIL Open Font License.
- Charts by [TradingView Lightweight Charts](https://www.tradingview.com/), Apache 2.0.
- Coin marks from Simple Icons. They belong to their owners, are used only to identify each market and imply no endorsement.
- The homepage iceberg is an AI-generated image.

No open source license is granted for Glacier's own code or brand assets.
