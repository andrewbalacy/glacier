import { expect, it } from "vitest";
import type { Analytics, AssetSummary, Depth } from "./api-client";
import { computeMarketIntelligence } from "./market-intelligence";

function signals(histogram: number[], imbalance = 0) {
  return computeMarketIntelligence(
    { price: 100 } as AssetSummary,
    {
      indicators: { macd_hist: histogram, rsi_14: [], ema_12: [], ema_26: [], atr_14: [] },
      regime: { regime: "high_volatility" },
      support_resistance: [],
    } as unknown as Analytics,
    { imbalance } as Depth,
  );
}

it.each([
  { bars: [4, 2], label: "Weakening", tone: "warn" },
  { bars: [-4, -2], label: "Weakening", tone: "warn" },
  { bars: [2, 4], label: "Strengthening", tone: "up" },
  { bars: [-2, -4], label: "Strengthening", tone: "down" },
  { bars: [2, 2], label: "Steady", tone: "neutral" },
  { bars: [2], label: "No data", tone: "neutral" },
])("shows $label in $tone for histogram $bars", ({ bars, label, tone }) => {
  expect(signals(bars).momentum).toEqual({ label, tone });
});

it("keeps volatility independent of liquidity direction", () => {
  const result = signals([], -0.2);
  expect(result.volatility.tone).toBe("warn");
  expect(result.trend.tone).toBe("warn");
  expect(result.liquidity.tone).toBe("down");
  expect(signals([], 0.1).liquidity.tone).toBe("neutral");
  expect(signals([], 0.2).liquidity.tone).toBe("up");
});
