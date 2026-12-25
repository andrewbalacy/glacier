import type { Analytics, AssetSummary, Depth, SupportResistanceLevel } from "./api-client";
import { formatPrice } from "./format";

export type IntelligenceTone = "up" | "down" | "neutral" | "warn";

export type MarketIntelligence = {
  trend: { label: string; tone: IntelligenceTone };
  supportLabel: string | null;
  resistanceLabel: string | null;
  momentum: { label: string; tone: IntelligenceTone };
  volatility: { label: string; tone: IntelligenceTone; detail: string };
  liquidity: { label: string; tone: IntelligenceTone };
  breachedSupport: SupportResistanceLevel | null;
  reclaimedResistance: SupportResistanceLevel | null;
  rsi: number | null;
  macdHist: number | null;
  ema12: number | null;
  ema26: number | null;
  atr: number | null;
};

export function lastDefined(values: (number | null)[]): number | null {
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) return values[i];
  }
  return null;
}

export function zipTs(ts: string[], values: (number | null)[]) {
  return ts.map((t, i) => ({ ts: t, value: values[i] }));
}

function rangeLabel(prices: number[]): string | null {
  if (prices.length === 0) return null;
  if (prices.length === 1) return formatPrice(prices[0]);
  return `${formatPrice(prices[0])} – ${formatPrice(prices[prices.length - 1])}`;
}

/**
 * Single source of truth for every Market Intelligence / Technical
 * Indicators classification, shared by `/terminal` and `/asset/[symbol]`
 * so the two surfaces can never drift into inconsistent labels for the
 * same asset.
 */
export function computeMarketIntelligence(
  asset: AssetSummary,
  analytics: Analytics | null,
  depth: Depth | null,
): MarketIntelligence {
  const rsi = analytics ? lastDefined(analytics.indicators.rsi_14) : null;
  const macdHist = analytics ? lastDefined(analytics.indicators.macd_hist) : null;
  const macdHistSeries = analytics ? analytics.indicators.macd_hist.filter((v) => v !== null) : [];
  const ema12 = analytics ? lastDefined(analytics.indicators.ema_12) : null;
  const ema26 = analytics ? lastDefined(analytics.indicators.ema_26) : null;
  const atr = analytics ? lastDefined(analytics.indicators.atr_14) : null;

  const trend: { label: string; tone: IntelligenceTone } = analytics
    ? analytics.regime.regime === "trending_up"
      ? { label: "Bullish", tone: "up" }
      : analytics.regime.regime === "trending_down"
        ? { label: "Bearish", tone: "down" }
        : analytics.regime.regime === "high_volatility"
          ? { label: "Volatile", tone: "warn" }
          : { label: "Ranging", tone: "neutral" }
    : { label: "No data", tone: "neutral" };

  // Support/resistance — only levels still positionally relevant to the
  // CURRENT price. The backend's fractal-pivot detector labels each
  // level correctly for the moment it was detected, but ranks purely by
  // strength over the whole lookback window — on an asset that has
  // since moved sharply, the strongest-by-strength levels are often
  // stale, positioned on the wrong side of today's price.
  const currentPrice = asset.price;
  const activeSupports = analytics
    ? analytics.support_resistance.filter((l) => l.kind === "support" && l.price <= currentPrice)
    : [];
  const activeResistances = analytics
    ? analytics.support_resistance.filter((l) => l.kind === "resistance" && l.price >= currentPrice)
    : [];
  const supports = [...activeSupports]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 2)
    .map((l) => l.price)
    .sort((a, b) => a - b);
  const resistances = [...activeResistances]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 2)
    .map((l) => l.price)
    .sort((a, b) => a - b);

  // Prior support the price has since fallen through (now acting as a
  // ceiling, not a floor) and prior resistance it has since reclaimed —
  // same real backend levels, re-labeled by their relationship to the
  // current price rather than dropped silently.
  const breachedSupport =
    analytics
      ?.support_resistance.filter((l) => l.kind === "support" && l.price > currentPrice)
      .sort((a, b) => b.strength - a.strength)[0] ?? null;
  const reclaimedResistance =
    analytics
      ?.support_resistance.filter((l) => l.kind === "resistance" && l.price < currentPrice)
      .sort((a, b) => b.strength - a.strength)[0] ?? null;

  // Magnitude describes strength. The sign gives direction.
  const momentum: { label: string; tone: IntelligenceTone } = (() => {
    if (macdHist === null) return { label: "No data", tone: "neutral" };
    const prev = macdHistSeries.length >= 2 ? macdHistSeries[macdHistSeries.length - 2] : null;
    if (prev === null) return { label: "No data", tone: "neutral" };
    if (Math.abs(macdHist) === Math.abs(prev)) return { label: "Steady", tone: "neutral" };
    if (Math.abs(macdHist) < Math.abs(prev)) return { label: "Weakening", tone: "warn" };
    return { label: "Strengthening", tone: macdHist > 0 ? "up" : "down" };
  })();

  const volatility: MarketIntelligence["volatility"] = {
    label: !analytics ? "No data" : analytics.regime.regime === "high_volatility" ? "Elevated" : "Normal",
    tone: analytics?.regime.regime === "high_volatility" ? "warn" : "neutral",
    detail:
      "Volatility compares the 14-period average true range as a share of price with its recent history." +
      (atr !== null ? ` Current ATR(14): ${formatPrice(atr)}.` : ""),
  };

  const liquidity: { label: string; tone: IntelligenceTone } = !depth
    ? { label: "No data", tone: "neutral" }
    : depth.imbalance > 0.1
      ? { label: "Buy-side dominant", tone: "up" }
      : depth.imbalance < -0.1
        ? { label: "Sell-side dominant", tone: "down" }
        : { label: "Balanced", tone: "neutral" };

  return {
    trend,
    supportLabel: rangeLabel(supports),
    resistanceLabel: rangeLabel(resistances),
    momentum,
    volatility,
    liquidity,
    breachedSupport,
    reclaimedResistance,
    rsi,
    macdHist,
    ema12,
    ema26,
    atr,
  };
}
