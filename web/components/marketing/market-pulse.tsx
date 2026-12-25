import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getIngestionHealth, getMarkets, getOhlcv } from "@/lib/api-client";
import { AssetIcon } from "@/components/terminal/asset-icon";
import { Sparkline } from "@/components/terminal/sparkline";
import { formatPct, formatPrice } from "@/lib/format";

export async function MarketPulse() {
  const [markets, health] = await Promise.all([
    getMarkets().catch(() => []),
    getIngestionHealth().catch(() => null),
  ]);
  const traces = await Promise.all(markets.map(async asset =>
    (await getOhlcv(asset.symbol, 30).catch(() => [])).map(c => c.close)
  ));
  const status = !markets.length || !health ? "Unavailable" :
    markets.some(a => a.is_demo) ? "DEMO DATA" : health.freshness.stale || health.coverage.some(row => row.stale) ? "Stale" : "Live";

  return (
    <section className="gl-pulse" aria-label="Market Pulse">
      <Link href="/system" className="gl-feed">
        <h2>Market Pulse</h2>
        <small><i data-live={status === "Live"} />{status} · Kraken</small>
      </Link>
      {!markets.length && <p>Market data unavailable right now.</p>}
      {markets.map((asset, index) => {
        const values = traces[index];
        return (
          <Link key={asset.symbol} className="gl-quote" href={"/terminal?symbol=" + asset.symbol}>
            <AssetIcon symbol={asset.symbol} size={34} />
            <div>{asset.symbol.replace("-", " / ")}<small>{asset.is_demo ? "DEMO DATA" : asset.name}</small></div>
            <div className="gl-price">{formatPrice(asset.price)}
              <small title="Change since 00:00 UTC">
                <span className={asset.change_pct_24h >= 0 ? "text-positive" : "text-negative"}>
                  {formatPct(asset.change_pct_24h)}
                </span> Day
              </small>
            </div>
            <div className="gl-trace" title="Daily closes, last 30 days">
              {values.length > 1 && <Sparkline values={values} width={118} height={34}
                colorClassName="stroke-glacier-end" fillColor="#7cb5db" gradientId={asset.symbol} />}
              {values.length > 1 && <small>{values.length}D</small>}
            </div>
            <ChevronRight size={16} />
          </Link>
        );
      })}
    </section>
  );
}
