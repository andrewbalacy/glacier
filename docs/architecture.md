# Glacier architecture

Browser → Next.js server components → FastAPI → PostgreSQL. The browser renders charts and stores preferences. Next requests snapshots on demand. The API computes indicators and resolves canonical asset symbols. System uses active symbols and coverage metadata without assuming contiguous IDs.

The FastAPI lifespan starts a scheduler when DATABASE_URL is configured. A database lock coordinates cycles. Each cycle uses active Kraken mappings for OHLC and Depth, with retries, provider-aware upserts, snapshot pruning and fetch logs. Daily history and recent depth have different retention behavior. See [data sources](data-sources.md).

Hosted targets are Vercel, Railway and Supabase. Only FastAPI connects to PostgreSQL using SQLAlchemy and asyncpg. Local testing uses a private socket and a loopback API. Access depends on database grants and policies.

In production the Next.js server signs each market read with an HMAC over the path, query, time and visitor address. The API rejects unsigned or stale requests. See `web/lib/request-signature.ts` and `api/tests/test_security.py`.

## Demo vs. real data isolation

A dedicated `providers` row (`code='demo'`, `is_synthetic=true`) plus a `BEFORE INSERT OR UPDATE` trigger on `ohlcv` that derives `is_demo` from the row's provider makes it structurally impossible for application code to write a demo row that collides with, or is mistaken for, real exchange data — the uniqueness constraint `(asset_id, provider_id, interval, ts)` already puts demo and real rows in disjoint key spaces, and the trigger prevents the flag itself from ever disagreeing with the provider it's attached to.
