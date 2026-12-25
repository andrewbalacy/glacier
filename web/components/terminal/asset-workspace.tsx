import { getAnalytics, getDepth, getOhlcv, type AssetSummary } from "@/lib/api-client";
import { RangeSelector } from "./range-selector";
import { computeMarketIntelligence, zipTs } from "@/lib/market-intelligence";
import { MarketIntelligencePanel } from "@/components/terminal/market-intelligence-panel";
import { OrderBookPanel } from "@/components/terminal/order-book-panel";
import { TechnicalIndicatorsPanel } from "@/components/terminal/technical-indicators-panel";
import { MarketPerformancePanel } from "@/components/terminal/market-performance-panel";
import { ChartWorkspace } from "@/components/charts/chart-workspace";

export async function AssetWorkspace({ asset, range, direct = false }: {
  asset: AssetSummary;
  range: number;
  direct?: boolean;
}) {
  const symbol = asset.symbol;
  const [candles, depth, analytics] = await Promise.all([
    getOhlcv(symbol, range).catch(() => []),
    getDepth(symbol).catch(() => null),
    getAnalytics(symbol, range).catch(() => null),
  ]);

  const mi = computeMarketIntelligence(asset, analytics, depth);

  const hrefFor = (tf: number) => direct
    ? `/asset/${symbol}?tf=${tf}`
    : `/terminal?symbol=${symbol}&tf=${tf}`;

  return (
    <>
      <div className="desk-main">
        <ChartWorkspace
          terminal
          symbol={asset.symbol}
          name={asset.name}
          price={asset.price}
          changeAbs={asset.change_24h}
          changePct={asset.change_pct_24h}
          candles={candles}
          rangeSelector={
            <RangeSelector active={range} hrefFor={hrefFor} />
          }
          ema12={analytics ? zipTs(analytics.indicators.ts, analytics.indicators.ema_12) : []}
          ema26={analytics ? zipTs(analytics.indicators.ts, analytics.indicators.ema_26) : []}
          bbUpper={analytics ? zipTs(analytics.indicators.ts, analytics.indicators.bb_upper) : []}
          bbLower={analytics ? zipTs(analytics.indicators.ts, analytics.indicators.bb_lower) : []}
          srLevels={analytics ? analytics.support_resistance : []}
          zones={depth ? depth.zones : []}
        />

        <MarketIntelligencePanel
          symbol={asset.symbol}
          trend={mi.trend}
          support={mi.supportLabel}
          resistance={mi.resistanceLabel}
          momentum={mi.momentum}
          volatility={mi.volatility}
          liquidity={mi.liquidity}
          breachedSupport={mi.breachedSupport}
          reclaimedResistance={mi.reclaimedResistance}
        />
      </div>

      <div className="desk-stats">
        <div id="liquidity" className="scroll-mt-24">
          <OrderBookPanel depth={depth} />
        </div>
        <div id="analytics" className="scroll-mt-24">
          <TechnicalIndicatorsPanel
            rsi={mi.rsi}
            macdHist={mi.macdHist}
            ema12={mi.ema12}
            ema26={mi.ema26}
            atr={mi.atr}
            price={asset.price}
          />
        </div>
        <MarketPerformancePanel terminal asset={asset} />
      </div>
    </>
  );
}
