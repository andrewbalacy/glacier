-- 0002_order_book.sql
-- Glacier — Phase 2: order book depth snapshots.
--
-- Unlike ohlcv, each poll of this table is a genuinely new point-in-time
-- observation — there is no natural key to upsert against (Kraken's
-- /Depth endpoint has no candle-style timestamp), so ingestion appends
-- rows rather than upserting. Growth is bounded by a configurable
-- retention window (ORDER_BOOK_RETENTION_HOURS) pruned alongside
-- ingestion, not by this schema.

create table order_book_snapshots (
    id              bigint generated always as identity primary key,
    asset_id        bigint not null references assets(id) on delete cascade,
    provider_id     bigint not null references providers(id) on delete cascade,
    ts              timestamptz not null,  -- UTC, fetch time (not exchange-defined)
    best_bid        numeric not null,
    best_ask        numeric not null,
    mid_price       numeric not null,
    spread          numeric not null,
    spread_bps      numeric not null,
    bid_depth_usd   numeric not null,  -- notional value of top-N bid levels
    ask_depth_usd   numeric not null,  -- notional value of top-N ask levels
    imbalance       numeric not null,  -- (bid_depth - ask_depth) / (bid_depth + ask_depth), range [-1, 1]
    bids            jsonb not null,    -- top levels as [[price, volume], ...], best-first
    asks            jsonb not null,    -- top levels as [[price, volume], ...], best-first
    created_at      timestamptz not null default now()
);

create index idx_order_book_snapshots_lookup on order_book_snapshots(asset_id, provider_id, ts desc);

alter table order_book_snapshots enable row level security;

create policy "public read order_book_snapshots" on order_book_snapshots for select using (true);
