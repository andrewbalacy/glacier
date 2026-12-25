import type { IngestionHealth } from "./api-client";

export function systemState(health: IngestionHealth | null, markets: string[] | null) {
  if (!health) return "Unavailable";
  if (health.freshness.stale || health.coverage.some(row => row.stale)) return "Stale";
  const expected = health.active_symbols;
  if (!expected?.length || !markets || markets.length !== expected.length ||
      health.coverage.length !== expected.length || new Set(expected).size !== expected.length ||
      expected.some(symbol => !markets.includes(symbol) ||
        !health.coverage.some(row => row.symbol === symbol)) ||
      health.status !== "ok" || health.lock.locked === null || !health.recent_fetches.length ||
      health.coverage.some(row => row.gap_count > 0 || !row.actual_candle_count) ||
      health.recent_fetches.some(fetch => fetch.status !== "ok")) return "Degraded";
  return "Healthy";
}
