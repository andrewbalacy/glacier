import "./terminal.css";
import { getIngestionHealth, getMarket, getMarkets } from "@/lib/api-client";
import { EmptyState } from "@/components/terminal/empty-state";
import { MarketsPanel } from "@/components/terminal/markets-panel";
import { DataHealthPanel } from "@/components/terminal/data-health-panel";
import { AssetWorkspace } from "@/components/terminal/asset-workspace";
import { parseRange, parseTerminalSymbol } from "@/components/terminal/range-selector";

export default async function TerminalPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string; tf?: string }>;
}) {
  const { symbol: rawSymbol, tf } = await searchParams;
  const symbol = parseTerminalSymbol(rawSymbol);
  const range = parseRange(tf);

  const [assets, health] = await Promise.all([
    getMarkets().catch(() => null),
    getIngestionHealth().catch(() => null),
  ]);

  if (!assets) {
    return <EmptyState title="Market data unavailable" description="The market service did not respond. Refresh to try again." />;
  }

  if (assets.length === 0) {
    return (
      <EmptyState
        title="No market data yet"
        description="The ingestion scheduler hasn't completed its first run. This populates automatically within a minute of the API starting — refresh shortly."
      />
    );
  }

  const asset = assets.find((a) => a.symbol === symbol) ?? (await getMarket(symbol).catch(() => null));
  if (!asset) {
    return (
      <EmptyState
        title={`No data for "${symbol}"`}
        description="Choose a currently available pair from Markets."
      />
    );
  }

  return (
    <div className="gl-terminal">
      <h1 className="sr-only">Glacier terminal</h1>
      <div className="desk-strip">
        <MarketsPanel assets={assets} activeSymbol={symbol} tf={range} />
        <DataHealthPanel health={health} />
      </div>
      <AssetWorkspace asset={asset} range={range} />
    </div>
  );
}
