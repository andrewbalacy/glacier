import { formatPrice } from "@/lib/format";
import type { DepthLevel } from "@/lib/api-client";

const WIDTH = 400;
const HEIGHT = 140;
const HALF = WIDTH / 2;

/**
 * Cumulative order-book depth: at each level, cumulative volume = sum of
 * all resting size from the best price out to that level — the
 * standard "how much size would a market order this size eat through"
 * view, which is why both curves start small near mid-price and rise
 * toward the edges. X position is by level rank (not a linear price
 * scale) to keep unevenly-spaced levels readable — real analytical
 * content (cumulative resting liquidity), presented at the resolution
 * the API actually returns (top 20 levels per side).
 */
export function DepthChart({ bids, asks }: { bids: DepthLevel[]; asks: DepthLevel[] }) {
  const n = Math.min(bids.length, asks.length, 20);
  if (n < 2) return null;

  const cumulative = (levels: DepthLevel[]): number[] => {
    const sums: number[] = [];
    levels.slice(0, n).forEach((l, i) => sums.push((sums[i - 1] ?? 0) + l.volume));
    return sums;
  };
  const bidCum = cumulative(bids);
  const askCum = cumulative(asks);

  const bidPoints = bids.slice(0, n).map((l, i) => ({
    x: HALF - (i / (n - 1)) * HALF,
    y: bidCum[i],
    price: l.price,
  }));
  const askPoints = asks.slice(0, n).map((l, i) => ({
    x: HALF + (i / (n - 1)) * HALF,
    y: askCum[i],
    price: l.price,
  }));

  const maxCum = Math.max(...bidPoints.map((p) => p.y), ...askPoints.map((p) => p.y)) || 1;
  const scaleY = (y: number) => HEIGHT - (y / maxCum) * (HEIGHT - 8) - 4;

  const bidLine = bidPoints.map((p) => `${p.x.toFixed(1)} ${scaleY(p.y).toFixed(1)}`).join(" L ");
  const askLine = askPoints.map((p) => `${p.x.toFixed(1)} ${scaleY(p.y).toFixed(1)}`).join(" L ");
  const bidArea = `M ${HALF} ${HEIGHT} L ${bidLine} L 0 ${HEIGHT} Z`;
  const askArea = `M ${HALF} ${HEIGHT} L ${askLine} L ${WIDTH} ${HEIGHT} Z`;

  return (
    <div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label="Cumulative order book depth">
        <line x1={HALF} y1={0} x2={HALF} y2={HEIGHT} stroke="rgba(165,216,243,0.35)" strokeDasharray="2,3" />
        <path d={bidArea} fill="rgba(34,197,94,0.16)" />
        <path d={askArea} fill="rgba(239,68,68,0.16)" />
        <path d={`M ${bidLine}`} fill="none" stroke="#22C55E" strokeWidth={1.5} />
        <path d={`M ${askLine}`} fill="none" stroke="#EF4444" strokeWidth={1.5} />
      </svg>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-muted-foreground">
        <span>{formatPrice(bidPoints[bidPoints.length - 1].price)}</span>
        <span className="text-muted-foreground/80">mid</span>
        <span>{formatPrice(askPoints[askPoints.length - 1].price)}</span>
      </div>
    </div>
  );
}
