"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import {
  CandlestickChart,
  type CandleInput,
  type LineOverlay,
  type PriceLineSpec,
} from "@/components/charts/candlestick-chart";
import { AssetIcon } from "@/components/terminal/asset-icon";
import { PriceChange } from "@/components/terminal/price-change";
import { IndicatorsMenu } from "@/components/terminal/indicators-menu";
import { ChartSettingsPopover } from "@/components/terminal/chart-settings-popover";
import { useChartPreferences } from "@/hooks/use-chart-preferences";
import { withOpacity } from "@/lib/chart-theme";
import { formatPrice } from "@/lib/format";

type TsValue = { ts: string; value: number | null };
type SrLevel = { price: number; kind: "support" | "resistance"; strength: number };
type Zone = { price_low: number; price_high: number; volume: number; side: "bid" | "ask" };

// Small on-toolbar legend so the chart's indicator colors are
// identifiable at a glance (matching which overlay is which), rather
// than only distinguishable by hue on the canvas itself.
function IndicatorLegendItem({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      {label} <span className="text-foreground/80">{value}</span>
    </span>
  );
}

export function ChartWorkspace({
  terminal = false,
  symbol,
  name,
  price,
  changeAbs,
  changePct,
  candles,
  rangeSelector,
  ema12,
  ema26,
  bbUpper,
  bbLower,
  srLevels,
  zones,
}: {
  terminal?: boolean;
  symbol: string;
  name: string;
  price: number;
  changeAbs: number;
  changePct: number;
  candles: CandleInput[];
  rangeSelector: React.ReactNode;
  ema12: TsValue[];
  ema26: TsValue[];
  bbUpper: TsValue[];
  bbLower: TsValue[];
  srLevels: SrLevel[];
  zones: Zone[];
}) {
  const { prefs, updateColor, updateIndicatorColor, updateIndicator, update, reset } = useChartPreferences();
  const [hovered, setHovered] = useState<CandleInput | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const plot = useRef<HTMLDivElement>(null);
  const [plotHeight, setPlotHeight] = useState(460);

  useEffect(() => {
    if (!terminal || fullscreen || !plot.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height) setPlotHeight(Math.round(entry.contentRect.height));
    });
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, [terminal, fullscreen]);

  const [viewportHeight, setViewportHeight] = useState(800);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setFullscreen(false);
    };
    const onResize = () => setViewportHeight(window.innerHeight);
    onResize();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [fullscreen]);

  const overlays: LineOverlay[] = useMemo(() => {
    const list: LineOverlay[] = [];
    if (prefs.indicators.ema) {
      list.push({ color: prefs.indicatorColors.ema, data: ema12 });
      list.push({ color: withOpacity(prefs.indicatorColors.ema, 0.6), data: ema26 });
    }
    if (prefs.indicators.bb) {
      list.push({ color: withOpacity(prefs.indicatorColors.bb, 0.25), data: bbUpper });
      list.push({ color: withOpacity(prefs.indicatorColors.bb, 0.25), data: bbLower });
    }
    return list;
  }, [prefs.indicators.ema, prefs.indicators.bb, prefs.indicatorColors, ema12, ema26, bbUpper, bbLower]);

  const priceLines: PriceLineSpec[] = useMemo(() => {
    const list: PriceLineSpec[] = [];
    if (prefs.indicators.sr) {
      // Only levels still positionally relevant to the current price —
      // a "support" level the price has since risen above (or a
      // "resistance" it has since fallen below) is stale, not active;
      // see the same filter and its rationale in terminal/page.tsx.
      const active = srLevels.filter(
        (l) => (l.kind === "support" && l.price <= price) || (l.kind === "resistance" && l.price >= price),
      );
      for (const lvl of [...active].sort((a, b) => b.strength - a.strength).slice(0, 3)) {
        list.push({
          price: lvl.price,
          color: withOpacity(prefs.indicatorColors.sr, prefs.srOpacity),
          title: `${lvl.kind} (×${lvl.strength})`,
        });
      }
    }
    if (prefs.indicators.zones) {
      for (const zone of zones) {
        list.push({
          price: (zone.price_low + zone.price_high) / 2,
          color: withOpacity(zone.side === "bid" ? "#22C55E" : "#EF4444", prefs.srOpacity),
          title: `${zone.side} zone · ${zone.volume.toFixed(2)}`,
        });
      }
    }
    return list;
  }, [prefs.indicators.sr, prefs.indicators.zones, prefs.indicatorColors.sr, prefs.srOpacity, srLevels, zones, price]);

  const latest = candles.length > 0 ? candles[candles.length - 1] : null;
  const displayed = hovered ?? latest;

  const lastValue = (series: TsValue[]): number | null => {
    for (let i = series.length - 1; i >= 0; i--) {
      if (series[i].value !== null) return series[i].value;
    }
    return null;
  };
  const ema12Last = lastValue(ema12);
  const ema26Last = lastValue(ema26);
  const bbUpperLast = lastValue(bbUpper);
  const bbLowerLast = lastValue(bbLower);

  const content = (
    <>
      <div className="gradient-chart-panel relative flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-3">
          <AssetIcon symbol={symbol} size={28} />
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-sm font-semibold">{symbol.replace("-", " / ")}</span>
              <span className="text-xs text-muted-foreground">{name}{terminal && " · Daily candles"}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-xl font-semibold tabular-nums">{formatPrice(price)}</span>
              <PriceChange changeAbs={changeAbs} changePct={changePct} className={terminal ? (changePct >= 0 ? "text-positive" : "text-negative") : undefined} />
            </div>
          </div>
        </div>
        <div className="desk-tools flex items-center gap-2">
          {rangeSelector}
          <IndicatorsMenu
            active={prefs.indicators}
            onToggle={(key) => updateIndicator(key, !prefs.indicators[key])}
          />
          <ChartSettingsPopover
            prefs={prefs}
            updateColor={updateColor}
            updateIndicatorColor={updateIndicatorColor}
            update={update}
            reset={reset}
          />
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-pressed={fullscreen}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:border-glacier-mid/40 hover:text-glacier-end"
          >
            {fullscreen ? (
              <Minimize2 className="size-3.5" strokeWidth={1.75} />
            ) : (
              <Maximize2 className="size-3.5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border/60 px-4 py-2 font-mono text-[11px] tabular-nums">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
          {displayed ? (
            <>
              <span>
                O <span className="text-foreground/80">{formatPrice(displayed.open)}</span>
              </span>
              <span>
                H <span className="text-positive/90">{formatPrice(displayed.high)}</span>
              </span>
              <span>
                L <span className="text-negative/90">{formatPrice(displayed.low)}</span>
              </span>
              <span>
                C <span className="text-foreground/80">{formatPrice(displayed.close)}</span>
              </span>
              {displayed.volume !== undefined ? (
                <span>
                  V <span className="text-foreground/80">{displayed.volume.toFixed(2)}</span>
                </span>
              ) : null}
            </>
          ) : (
            <span>No candle data</span>
          )}
        </div>
        {prefs.indicators.ema || prefs.indicators.bb ? (
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
            {prefs.indicators.ema && ema12Last !== null ? (
              <IndicatorLegendItem color={prefs.indicatorColors.ema} label="EMA 12" value={formatPrice(ema12Last)} />
            ) : null}
            {prefs.indicators.ema && ema26Last !== null ? (
              <IndicatorLegendItem
                color={withOpacity(prefs.indicatorColors.ema, 0.6)}
                label="EMA 26"
                value={formatPrice(ema26Last)}
              />
            ) : null}
            {prefs.indicators.bb && bbUpperLast !== null && bbLowerLast !== null ? (
              <IndicatorLegendItem
                color={prefs.indicatorColors.bb}
                label="BB (20,2)"
                value={`${formatPrice(bbLowerLast)} – ${formatPrice(bbUpperLast)}`}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <div ref={plot} className="desk-plot px-2 pb-3">
        {candles.length > 0 ? (
          <CandlestickChart
            data={candles}
            overlays={overlays}
            priceLines={priceLines}
            showVolume={prefs.indicators.volume}
            showGrid={prefs.showGrid}
            colors={prefs.colors}
            height={fullscreen ? Math.max(480, viewportHeight - 220) : plotHeight}
            onCrosshairMove={setHovered}
          />
        ) : (
          <div className="flex h-[460px] items-center justify-center text-sm text-muted-foreground">
            No candle data available for this range.
          </div>
        )}
      </div>
    </>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background">{content}</div>
    );
  }

  return <div className="desk-chart overflow-hidden rounded-lg border border-border bg-panel">{content}</div>;
}
