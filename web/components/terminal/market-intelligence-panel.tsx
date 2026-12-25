import { TrendingUp, TrendingDown, Minus, Layers, Activity, Droplet } from "lucide-react";
import { InfoTooltip } from "@/components/terminal/info-tooltip";
import { formatPrice } from "@/lib/format";
import type { IntelligenceTone } from "@/lib/market-intelligence";

export type { IntelligenceTone };

import { ToneBadge } from "./tone-badge";

function Row({
  icon: Icon,
  label,
  info,
  children,
  stacked = false,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  info?: React.ReactNode;
  children: React.ReactNode;
  /** Values too wide to share a line with the label (a price range, a
   * price + badge) get their own line below instead of truncating the
   * label — labels are never sacrificed for a long value. */
  stacked?: boolean;
}) {
  if (stacked) {
    return (
      <div className="flex flex-col gap-1.5 px-4 py-3">
        <div className="flex items-center gap-2.5 text-sm text-foreground/85">
          <Icon className="size-4 shrink-0 text-glacier-mid" strokeWidth={1.75} />
          {label}
          {info}
        </div>
        <div className="flex items-center justify-end gap-2 pl-[1.625rem]">{children}</div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5 text-sm text-foreground/85">
        <Icon className="size-4 shrink-0 text-glacier-mid" strokeWidth={1.75} />
        <span className="truncate">{label}</span>
        {info}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

type SrLevel = { price: number; kind: "support" | "resistance"; strength: number };

export function MarketIntelligencePanel({
  symbol,
  trend,
  support,
  resistance,
  momentum,
  volatility,
  liquidity,
  breachedSupport,
  reclaimedResistance,
}: {
  symbol: string;
  trend: { label: string; tone: IntelligenceTone };
  support: string | null;
  resistance: string | null;
  momentum: { label: string; tone: IntelligenceTone };
  volatility: { label: string; tone: IntelligenceTone; detail: string };
  liquidity: { label: string; tone: IntelligenceTone };
  breachedSupport?: SrLevel | null;
  reclaimedResistance?: SrLevel | null;
}) {
  return (
    <div className="rounded-lg border border-border bg-panel">
      <div className="panel-header-accent border-b border-border px-4 py-3">
        <div className="text-sm font-semibold">Market Intelligence</div>
        <div className="text-xs text-muted-foreground">
          Key levels and market context for {symbol.split("-")[0]}
        </div>
      </div>
      <div className="divide-y divide-border">
        <Row icon={trend.tone === "down" ? TrendingDown : trend.tone === "up" ? TrendingUp : Minus} label="Trend"
          info={<InfoTooltip label="Market regime">High volatility takes priority. Otherwise, moving average separation and slope distinguish an uptrend, downtrend or ranging market.</InfoTooltip>}
        >
          <ToneBadge label={trend.label} tone={trend.tone} />
        </Row>
        <Row
          icon={Layers}
          label="Support"
          stacked
          info={
            <InfoTooltip label="Support">Up to two strong pivot levels at or below the current price where buyers previously stepped in.</InfoTooltip>
          }
        >
          <span className="font-mono text-xs tabular-nums text-foreground/85">{support ?? "—"}</span>
        </Row>
        <Row
          icon={Layers}
          label="Resistance"
          stacked
          info={
            <InfoTooltip label="Resistance">Up to two strong pivot levels at or above the current price where sellers previously stepped in.</InfoTooltip>
          }
        >
          <span className="font-mono text-xs tabular-nums text-foreground/85">{resistance ?? "—"}</span>
        </Row>
        {breachedSupport ? (
          <Row
            icon={Layers}
            label="Prior support"
            stacked
            info={
              <InfoTooltip label="Prior support">Price fell below this support level. It may now act as resistance.</InfoTooltip>
            }
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs tabular-nums text-foreground/85">
                {formatPrice(breachedSupport.price)}
              </span>
              <ToneBadge label="Breached" tone="warn" />
            </div>
          </Row>
        ) : null}
        {reclaimedResistance ? (
          <Row
            icon={Layers}
            label="Prior resistance"
            stacked
            info={
              <InfoTooltip label="Prior resistance">Price rose above this resistance level. It may now act as support.</InfoTooltip>
            }
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs tabular-nums text-foreground/85">
                {formatPrice(reclaimedResistance.price)}
              </span>
              <ToneBadge label="Reclaimed" tone="up" />
            </div>
          </Row>
        ) : null}
        <Row
          icon={Activity}
          label="Momentum"
          info={<InfoTooltip label="Momentum">Compares the last two MACD histogram bars. Moving farther from zero means strengthening momentum in either direction. Moving closer means weakening.</InfoTooltip>}
        >
          <ToneBadge label={momentum.label} tone={momentum.tone} />
        </Row>
        <Row
          icon={Activity}
          label="Volatility"
          info={<InfoTooltip label="Volatility">{volatility.detail}</InfoTooltip>}
        >
          <ToneBadge label={volatility.label} tone={volatility.tone} />
        </Row>
        <Row
          icon={Droplet}
          label="Liquidity"
          info={<InfoTooltip label="Liquidity">A bid or ask imbalance beyond 10% marks that side as dominant. Smaller differences count as balanced.</InfoTooltip>}
        >
          <ToneBadge label={liquidity.label} tone={liquidity.tone} />
        </Row>
      </div>
    </div>
  );
}
