import { InfoTooltip } from "@/components/terminal/info-tooltip";
import { formatCompactAssetUnits, formatPct, formatPrice } from "@/lib/format";
import type { AssetSummary } from "@/lib/api-client";

export function MarketPerformancePanel({ asset, terminal }: { asset: AssetSummary; terminal?: boolean }) {
  const base = asset.symbol.split("-")[0];

  return (
    <div className="rounded-lg border border-border bg-panel">
      <div className="panel-header-accent flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="text-sm font-semibold">Market Performance</span>
        <InfoTooltip>
          Since the most recent UTC midnight — only daily candles are ingested, so this is
          not a rolling 24-hour window.
        </InfoTooltip>
      </div>
      <div className="grid grid-cols-2 gap-px bg-border">
        <div className="bg-panel px-4 py-3">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Day Change</div>
          <div
            className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
              asset.change_pct_24h >= 0 ? "text-positive" : "text-negative"
            }`}
          >
            {formatPct(asset.change_pct_24h)}
          </div>
        </div>
        <div className="bg-panel px-4 py-3">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Day High</div>
          <div className="mt-0.5 font-mono text-sm tabular-nums">{formatPrice(asset.high_24h)}</div>
        </div>
        <div className="bg-panel px-4 py-3">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Day Low</div>
          <div className="mt-0.5 font-mono text-sm tabular-nums">{formatPrice(asset.low_24h)}</div>
        </div>
        <div className="bg-panel px-4 py-3">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Day Volume</div>
          <div className="mt-0.5 font-mono text-sm tabular-nums">
            {formatCompactAssetUnits(asset.volume_24h)} {base}
          </div>
        </div>
      </div>
      {terminal && asset.high_24h > asset.low_24h && (
        <div className="desk-range">
          <div className="flex justify-between"><span>Day range</span><span>Current price</span></div>
          <div className="desk-track">
            <span style={{ left: `${100 * (asset.price - asset.low_24h) / (asset.high_24h - asset.low_24h)}%` }} />
          </div>
          <div className="flex justify-between font-mono"><span>{formatPrice(asset.low_24h)}</span><span>{formatPrice(asset.high_24h)}</span></div>
        </div>
      )}
      <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        Since 00:00 UTC · volume in {base}, not USD
      </div>
    </div>
  );
}
