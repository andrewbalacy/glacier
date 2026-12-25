import "./markets.css";
import { getAnalytics, getDepth, getIngestionHealth, getMarkets, getOhlcv } from "@/lib/api-client";
import { lastDefined } from "@/lib/market-intelligence";
import { DataHealthPanel } from "@/components/terminal/data-health-panel";
import { EmptyState } from "@/components/terminal/empty-state";
import { Screener } from "@/components/terminal/screener";
import "../terminal/terminal.css";

export default async function MarketsPage() {
  const [assets, health] = await Promise.all([
    getMarkets().catch(() => null),
    getIngestionHealth().catch(() => null),
  ]);
  const snapshot = new Date().getTime();
  const rows = await Promise.all((assets ?? []).map(async asset => {
    const [candles, depth, analytics] = await Promise.all([
      getOhlcv(asset.symbol, 90).catch(() => []),
      getDepth(asset.symbol).catch(() => null),
      getAnalytics(asset.symbol, 30).catch(() => null),
    ]);
    const age = (snapshot - Date.parse(asset.ingested_at)) / 1000;
    return {
      asset,
      stale: health ? age > health.freshness.stale_threshold_seconds : null,
      closes: candles.map(({ ts, close }) => ({ date: ts.slice(0,10), close })),
      rsi: analytics ? lastDefined(analytics.indicators.rsi_14) : null,
      book: depth && { bid: depth.bid_depth_usd, ask: depth.ask_depth_usd, spread: depth.spread_bps, imbalance: depth.imbalance },
    };
  }));
  return (
    <div className="gl-view">
      <div className="view-heading">
        <div><h1>Markets</h1><p>Kraken spot pairs in USD. Day statistics reset at 00:00 UTC.</p></div>
        <DataHealthPanel health={health} />
      </div>
      {rows.length ? <Screener rows={rows} /> :
        <EmptyState title={assets ? "No pairs available" : "Market data unavailable"} description="Refresh to request the latest Kraken data." />}
    </div>
  );
}
