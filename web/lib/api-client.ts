import "server-only";
import { headers } from "next/headers";
import { signMarketRead } from "./request-signature";
import { connection } from "next/server";
export type AssetSummary = {
  symbol: string;
  name: string;
  price: number;
  change_24h: number;
  change_pct_24h: number;
  high_24h: number;
  low_24h: number;
  volume_24h: number;
  as_of: string;
  ingested_at: string;
  is_demo: boolean;
};

export type Candle = {
  ts: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  is_final: boolean;
};

export type DepthLevel = { price: number; volume: number };

export type LiquidityZone = {
  price_low: number;
  price_high: number;
  volume: number;
  side: "bid" | "ask";
};

export type Depth = {
  symbol: string;
  best_bid: number;
  best_ask: number;
  mid_price: number;
  spread: number;
  spread_bps: number;
  bid_depth_usd: number;
  ask_depth_usd: number;
  imbalance: number;
  bids: DepthLevel[];
  asks: DepthLevel[];
  zones: LiquidityZone[];
  as_of: string;
};

export type SpreadHistoryPoint = { ts: string; spread_bps: number; imbalance: number };

export type IndicatorSeries = {
  ts: string[];
  sma_20: (number | null)[];
  ema_12: (number | null)[];
  ema_26: (number | null)[];
  rsi_14: (number | null)[];
  macd_line: (number | null)[];
  macd_signal: (number | null)[];
  macd_hist: (number | null)[];
  bb_upper: (number | null)[];
  bb_middle: (number | null)[];
  bb_lower: (number | null)[];
  atr_14: (number | null)[];
};

export type SupportResistanceLevel = {
  price: number;
  kind: "support" | "resistance";
  strength: number;
  ts: string;
};

export type Regime = {
  regime: "trending_up" | "trending_down" | "ranging" | "high_volatility";
  confidence: number;
  method: string;
};

export type Analytics = {
  symbol: string;
  indicators: IndicatorSeries;
  support_resistance: SupportResistanceLevel[];
  regime: Regime;
  as_of: string;
};

export type IngestionHealth = {
  active_symbols?: string[];
  status: string;
  freshness: {
    last_successful_fetch_at: string | null;
    seconds_since_last_success: number | null;
    stale: boolean;
    stale_threshold_seconds: number;
  };
  lock: { locked: boolean | null; locked_by: string | null; heartbeat_at: string | null };
  coverage: {
    asset_id: number;
    symbol?: string;
    stale?: boolean;
    provider_id: number;
    interval: string;
    earliest_ts: string | null;
    latest_ts: string | null;
    actual_candle_count: number | null;
    gap_count: number;
    last_checked_at: string | null;
  }[];
  recent_fetches: {
    provider_id: number;
    pair: string | null;
    status: string;
    rows_fetched: number;
    rows_upserted: number;
    error: string | null;
    latency_ms: number | null;
    fetched_at: string;
  }[];
};

// Local preview never falls back to the deployed service on failure.
const production = process.env.NODE_ENV === "production";
const configured = process.env.GLACIER_API_ORIGIN ?? process.env.NEXT_PUBLIC_API_BASE_URL;
const API_BASE = production
  ? configured
  : process.env.GLACIER_LOCAL === "1" ? "http://127.0.0.1:8001" : configured ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  // Never prerender an unavailable market response into the production build.
  await connection();
  if (!API_BASE || (production && API_BASE !== "https://liquidity-finder-production.up.railway.app")) {
    throw new Error("Market service origin is not configured for this release");
  }
  const target = new URL(path, API_BASE);
  if (target.origin !== new URL(API_BASE).origin) throw new Error("Unexpected market origin");
  const outgoing = new Headers();
  if (production && process.env.VERCEL === "1") {
    const client = (await headers()).get("x-vercel-forwarded-for");
    outgoing.set("x-glacier-request", signMarketRead(
      target.pathname + target.search, client, process.env.GLACIER_REQUEST_KEY,
    ));
  }
  const res = await fetch(target, { headers: outgoing, cache: "no-store", redirect: "error" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.detail ?? `Request failed with status ${res.status}`);
  }
  return res.json();
}

export function getMarkets(): Promise<AssetSummary[]> {
  return fetchJson<AssetSummary[]>("/markets");
}

export function getMarket(symbol: string): Promise<AssetSummary> {
  return fetchJson<AssetSummary>(`/markets/${encodeURIComponent(symbol)}`);
}

export function getOhlcv(symbol: string, limit = 90): Promise<Candle[]> {
  return fetchJson<Candle[]>(`/ohlcv?symbol=${encodeURIComponent(symbol)}&limit=${limit}`);
}

export function getDepth(symbol: string): Promise<Depth> {
  return fetchJson<Depth>(`/depth?symbol=${encodeURIComponent(symbol)}`);
}

export function getDepthHistory(symbol: string, limit = 50): Promise<SpreadHistoryPoint[]> {
  return fetchJson<SpreadHistoryPoint[]>(
    `/depth/history?symbol=${encodeURIComponent(symbol)}&limit=${limit}`,
  );
}

export function getAnalytics(symbol: string, limit = 180): Promise<Analytics> {
  return fetchJson<Analytics>(`/analytics?symbol=${encodeURIComponent(symbol)}&limit=${limit}`);
}

export function getIngestionHealth(): Promise<IngestionHealth> {
  return fetchJson<IngestionHealth>("/health/ingestion");
}
