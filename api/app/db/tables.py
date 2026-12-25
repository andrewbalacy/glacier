"""SQLAlchemy Core table definitions mirroring supabase/migrations/*.sql.

This is a read/query layer only (see ADR 0002) — it does not generate or
own migrations. Columns here must match the SQL exactly; if they drift,
the SQL is correct and this file is the bug.
"""

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Integer,
    MetaData,
    Numeric,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP

metadata = MetaData()

providers = Table(
    "providers",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("code", Text, nullable=False),
    Column("name", Text, nullable=False),
    Column("is_synthetic", Boolean, nullable=False),
    Column("created_at", TIMESTAMP(timezone=True)),
)

assets = Table(
    "assets",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("symbol", Text, nullable=False),
    Column("name", Text, nullable=False),
    Column("asset_class", Text, nullable=False),
    Column("is_active", Boolean, nullable=False),
    Column("created_at", TIMESTAMP(timezone=True)),
)

asset_provider_mappings = Table(
    "asset_provider_mappings",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("asset_id", BigInteger, nullable=False),
    Column("provider_id", BigInteger, nullable=False),
    Column("provider_pair", Text, nullable=False),
    Column("created_at", TIMESTAMP(timezone=True)),
)

ohlcv = Table(
    "ohlcv",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("asset_id", BigInteger, nullable=False),
    Column("provider_id", BigInteger, nullable=False),
    Column("interval", Text, nullable=False),
    Column("ts", TIMESTAMP(timezone=True), nullable=False),
    Column("open", Numeric, nullable=False),
    Column("high", Numeric, nullable=False),
    Column("low", Numeric, nullable=False),
    Column("close", Numeric, nullable=False),
    Column("volume", Numeric, nullable=False),
    Column("vwap", Numeric),
    Column("trade_count", Integer),
    Column("is_final", Boolean, nullable=False),
    Column("is_demo", Boolean, nullable=False),
    Column("created_at", TIMESTAMP(timezone=True)),
    Column("updated_at", TIMESTAMP(timezone=True)),
    UniqueConstraint(
        "asset_id",
        "provider_id",
        "interval",
        "ts",
        name="ohlcv_asset_id_provider_id_interval_ts_key",
    ),
)

ingestion_coverage = Table(
    "ingestion_coverage",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("asset_id", BigInteger, nullable=False),
    Column("provider_id", BigInteger, nullable=False),
    Column("interval", Text, nullable=False),
    Column("earliest_ts", TIMESTAMP(timezone=True)),
    Column("latest_ts", TIMESTAMP(timezone=True)),
    Column("expected_candle_count", Integer),
    Column("actual_candle_count", Integer),
    Column("gap_count", Integer, nullable=False),
    Column("last_checked_at", TIMESTAMP(timezone=True)),
    UniqueConstraint(
        "asset_id",
        "provider_id",
        "interval",
        name="ingestion_coverage_asset_id_provider_id_interval_key",
    ),
)

data_fetch_log = Table(
    "data_fetch_log",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("provider_id", BigInteger, nullable=False),
    Column("endpoint", Text, nullable=False),
    Column("pair", Text),
    Column("interval", Text),
    Column("run_type", Text, nullable=False),
    Column("rows_fetched", Integer, nullable=False),
    Column("rows_upserted", Integer, nullable=False),
    Column("status", Text, nullable=False),
    Column("error", Text),
    Column("latency_ms", Integer),
    Column("fetched_at", TIMESTAMP(timezone=True)),
)

ingestion_lock = Table(
    "ingestion_lock",
    metadata,
    Column("id", Boolean, primary_key=True),
    Column("locked", Boolean, nullable=False),
    Column("locked_by", Text),
    Column("locked_at", TIMESTAMP(timezone=True)),
    Column("heartbeat_at", TIMESTAMP(timezone=True)),
)

order_book_snapshots = Table(
    "order_book_snapshots",
    metadata,
    Column("id", BigInteger, primary_key=True),
    Column("asset_id", BigInteger, nullable=False),
    Column("provider_id", BigInteger, nullable=False),
    Column("ts", TIMESTAMP(timezone=True), nullable=False),
    Column("best_bid", Numeric, nullable=False),
    Column("best_ask", Numeric, nullable=False),
    Column("mid_price", Numeric, nullable=False),
    Column("spread", Numeric, nullable=False),
    Column("spread_bps", Numeric, nullable=False),
    Column("bid_depth_usd", Numeric, nullable=False),
    Column("ask_depth_usd", Numeric, nullable=False),
    Column("imbalance", Numeric, nullable=False),
    Column("bids", JSONB, nullable=False),
    Column("asks", JSONB, nullable=False),
    Column("created_at", TIMESTAMP(timezone=True)),
)
