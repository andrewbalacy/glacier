-- 0001_init.sql
-- Glacier — MVP foundation schema (Phase 0).
-- Scope: providers, assets, asset<->provider mappings, OHLCV, ingestion
-- bookkeeping (coverage, fetch log, single-writer lock). Order book
-- snapshots (Phase 2) and support/resistance + regime tables (Phase 3)
-- land in later numbered migrations.
--
-- This file is the single source of truth for schema (see ADR 0002).
-- No Alembic. api/app/db/ mirrors this for typed access only.

-- ============================================================
-- providers
-- ============================================================
create table providers (
    id              bigint generated always as identity primary key,
    code            text not null unique,
    name            text not null,
    -- is_synthetic marks the dedicated demo/seed provider. Real exchange
    -- providers (kraken, coinbase, ...) are always false. This is the
    -- structural anchor for demo/real data isolation on ohlcv below.
    is_synthetic    boolean not null default false,
    created_at      timestamptz not null default now()
);

comment on column providers.is_synthetic is
    'True only for the dedicated demo provider row. Drives ohlcv.is_demo via trigger — never set per-row.';

-- ============================================================
-- assets
-- ============================================================
create table assets (
    id              bigint generated always as identity primary key,
    symbol          text not null unique,          -- canonical, e.g. BTC-USD
    name            text not null,
    asset_class     text not null default 'crypto',
    is_active       boolean not null default true,
    created_at      timestamptz not null default now()
);

-- ============================================================
-- asset_provider_mappings
-- Decouples our canonical symbol from provider-specific pair codes
-- (e.g. Kraken's XBTUSD for BTC-USD).
-- ============================================================
create table asset_provider_mappings (
    id              bigint generated always as identity primary key,
    asset_id        bigint not null references assets(id) on delete cascade,
    provider_id     bigint not null references providers(id) on delete cascade,
    provider_pair   text not null,
    created_at      timestamptz not null default now(),
    unique (provider_id, provider_pair)
);

create index idx_asset_provider_mappings_asset on asset_provider_mappings(asset_id);

-- ============================================================
-- ohlcv
-- ============================================================
create table ohlcv (
    id              bigint generated always as identity primary key,
    asset_id        bigint not null references assets(id) on delete cascade,
    provider_id     bigint not null references providers(id) on delete cascade,
    interval        text not null,                 -- '1m','5m','15m','1h','4h','1d', ...
    ts              timestamptz not null,           -- UTC, candle open time
    open            numeric not null,
    high            numeric not null,
    low             numeric not null,
    close           numeric not null,
    volume          numeric not null,
    vwap            numeric,
    trade_count     integer,
    is_final        boolean not null default true,  -- false while the current candle is still open
    is_demo         boolean not null default false,  -- derived by trigger below, not set directly
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now(),
    -- Provider identity is part of uniqueness: two providers' candles for
    -- the same asset/interval/timestamp can never collide or overwrite
    -- each other, and demo data (always under the dedicated demo
    -- provider) occupies a structurally disjoint key space from real
    -- exchange data.
    unique (asset_id, provider_id, interval, ts)
);

create index idx_ohlcv_lookup on ohlcv(asset_id, provider_id, interval, ts desc);

-- Derive is_demo from the row's provider so application code cannot set
-- it inconsistently (e.g. is_demo=true against a real exchange provider).
create or replace function ohlcv_set_is_demo()
returns trigger as $$
begin
    select is_synthetic into new.is_demo
    from providers
    where id = new.provider_id;

    if new.is_demo is null then
        raise exception 'ohlcv.provider_id % does not reference a known provider', new.provider_id;
    end if;

    new.updated_at := now();
    return new;
end;
$$ language plpgsql;

create trigger trg_ohlcv_set_is_demo
    before insert or update on ohlcv
    for each row
    execute function ohlcv_set_is_demo();

-- ============================================================
-- ingestion_coverage — tracks historical coverage and gaps per
-- asset/provider/interval rather than assuming completeness.
-- ============================================================
create table ingestion_coverage (
    id                      bigint generated always as identity primary key,
    asset_id                bigint not null references assets(id) on delete cascade,
    provider_id             bigint not null references providers(id) on delete cascade,
    interval                text not null,
    earliest_ts             timestamptz,
    latest_ts               timestamptz,
    expected_candle_count   integer,
    actual_candle_count     integer,
    gap_count               integer not null default 0,
    last_checked_at         timestamptz,
    unique (asset_id, provider_id, interval)
);

-- ============================================================
-- data_fetch_log — ingestion audit trail (transparency requirement).
-- ============================================================
create table data_fetch_log (
    id              bigint generated always as identity primary key,
    provider_id     bigint not null references providers(id) on delete cascade,
    endpoint        text not null,
    pair            text,
    interval        text,
    run_type        text not null default 'live_poll',  -- 'live_poll' | 'backfill'
    rows_fetched    integer not null default 0,
    rows_upserted   integer not null default 0,
    status          text not null,                        -- 'ok' | 'error'
    error           text,
    latency_ms      integer,
    fetched_at      timestamptz not null default now()
);

create index idx_data_fetch_log_fetched_at on data_fetch_log(fetched_at desc);

-- ============================================================
-- ingestion_lock — single-row mutex so only one scheduler instance
-- performs writes at a time (defends against overlapping Railway
-- instances during a deploy).
-- ============================================================
create table ingestion_lock (
    id              boolean primary key default true check (id),  -- enforces exactly one row
    locked          boolean not null default false,
    locked_by       text,
    locked_at       timestamptz,
    heartbeat_at    timestamptz
);

insert into ingestion_lock (id, locked) values (true, false);

-- ============================================================
-- Row Level Security — public access is read-only by construction.
-- The anon role gets SELECT-only policies; no INSERT/UPDATE/DELETE
-- policy exists for it, so writes are denied by default. All writes
-- happen through the FastAPI service using the Supabase service-role
-- key, which bypasses RLS entirely.
-- ============================================================
alter table providers enable row level security;
alter table assets enable row level security;
alter table asset_provider_mappings enable row level security;
alter table ohlcv enable row level security;
alter table ingestion_coverage enable row level security;
alter table data_fetch_log enable row level security;
alter table ingestion_lock enable row level security;

create policy "public read providers" on providers for select using (true);
create policy "public read assets" on assets for select using (true);
create policy "public read asset_provider_mappings" on asset_provider_mappings for select using (true);
create policy "public read ohlcv" on ohlcv for select using (true);
create policy "public read ingestion_coverage" on ingestion_coverage for select using (true);
create policy "public read data_fetch_log" on data_fetch_log for select using (true);
create policy "public read ingestion_lock" on ingestion_lock for select using (true);

-- ============================================================
-- Seed reference data (config, not market data — no fabricated prices).
-- ============================================================
insert into providers (code, name, is_synthetic) values
    ('kraken', 'Kraken', false),
    ('demo', 'Demo / Illustrative Data', true);

insert into assets (symbol, name, asset_class) values
    ('BTC-USD', 'Bitcoin', 'crypto'),
    ('ETH-USD', 'Ethereum', 'crypto');

insert into asset_provider_mappings (asset_id, provider_id, provider_pair)
select a.id, p.id, m.provider_pair
from (values
    ('BTC-USD', 'kraken', 'XBTUSD'),
    ('ETH-USD', 'kraken', 'ETHUSD')
) as m(symbol, provider_code, provider_pair)
join assets a on a.symbol = m.symbol
join providers p on p.code = m.provider_code;
