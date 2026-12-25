import { DepthChart } from "@/components/terminal/depth-chart";
import { InfoTooltip } from "@/components/terminal/info-tooltip";
import type { Depth } from "@/lib/api-client";

export function OrderBookPanel({ depth }: { depth: Depth | null }) {
  return (
    <div className="rounded-lg border border-border bg-panel">
      <div className="panel-header-accent flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="text-sm font-semibold">Order Book Depth</span>
        <InfoTooltip label="Order book depth">Cumulative order size from the best bid or ask out to each price level.</InfoTooltip>
      </div>
      <div className="p-4">
        {depth ? (
          <>
            <DepthChart bids={depth.bids} asks={depth.asks} />
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
              <div>
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  Spread <InfoTooltip label="Bid-ask spread">The lowest ask minus the highest bid. Basis points express the gap relative to the midpoint. One basis point equals 0.01%.</InfoTooltip>
                </div>
                <div className="mt-0.5 font-mono text-sm tabular-nums">
                  ${depth.spread.toFixed(2)}{" "}
                  <span className="text-muted-foreground">({depth.spread_bps.toFixed(2)} bps)</span>
                </div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <span><span className="max-sm:hidden">Order Book </span>Imbalance</span>
                  <InfoTooltip label="Order book imbalance">Bid value minus ask value, divided by their total in USD. Positive values indicate more bid depth, negative values more ask depth.</InfoTooltip>
                </div>
                <div
                  className={`mt-0.5 font-mono text-sm tabular-nums ${
                    depth.imbalance > 0.1 ? "text-positive" : depth.imbalance < -0.1 ? "text-negative" : "text-foreground"
                  }`}
                >
                  {depth.imbalance >= 0 ? "+" : ""}
                  {(depth.imbalance * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Order book data not yet available.
          </div>
        )}
      </div>
    </div>
  );
}
