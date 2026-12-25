"use client";

import { useEffect, useState } from "react";
import { useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

export type PriceLineSpec = {
  price: number;
  color: string;
  title: string;
};

export type LineOverlay = {
  data: { ts: string; value: number | null }[];
  color: string;
  lineWidth?: 1 | 2 | 3 | 4;
};

export type CandleInput = {
  ts: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type ChartColorProps = {
  bullish: string;
  bearish: string;
};

// Financial semantics by default — candles are never a brand color. A
// `colors` prop lets the chart-theme system override the default pair
// without touching this default (used by anything that doesn't pass one).
const DEFAULT_COLORS: ChartColorProps = { bullish: "#22C55E", bearish: "#EF4444" };
const GRID_COLOR = "rgba(245,245,245,0.05)";
const BORDER_COLOR = "rgba(245,245,245,0.08)";
const TEXT_COLOR = "rgba(161,161,170,0.9)";
const CROSSHAIR_COLOR = "rgba(165,216,243,0.5)"; // Glacier blue — a restrained instrument-panel touch

function volumeColor(bullish: boolean, colors: ChartColorProps): string {
  const hex = bullish ? colors.bullish : colors.bearish;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, 0.5)`;
}

function toTime(ts: string): UTCTimestamp {
  return (new Date(ts).getTime() / 1000) as UTCTimestamp;
}

/**
 * Architecture note — chart lifecycle: the underlying `IChartApi`/candle
 * series are created ONCE, in a mount-only effect (empty deps), and torn
 * down ONLY on unmount. Every other prop — data, colors, grid, height —
 * is synced onto that SAME instance via its own effect using
 * `applyOptions()`/`setData()`, never by destroying and recreating the
 * chart. This matters for two reasons:
 *
 *  1. Zoom/pan preservation: recreating the chart on a color or grid
 *     change (the previous architecture) reset the visible range every
 *     time — acceptable for data changes (a genuinely new dataset
 *     legitimately resets the zoom, via `fitContent()` in the data
 *     effect below) but not for a cosmetic preference change.
 *  2. The fancy-canvas disposal race: `lightweight-charts` internally
 *     binds a `ResizeObserver`/device-pixel-ratio watcher to the canvas
 *     at chart-creation time, torn down in `chart.remove()`. Every real
 *     `remove()` + `createChart()` cycle is a chance for a late internal
 *     callback to touch the just-disposed binding ("Object is disposed",
 *     from fancy-canvas's `DevicePixelContentBoxBinding`). Going from
 *     "recreate on every range switch AND every settings change" to
 *     "create once per mount" removes the overwhelming majority of those
 *     cycles — rapid range/asset switching now calls `setData()` on a
 *     chart that was never disposed, rather than disposing and
 *     recreating it on every click.
 */
export function CandlestickChart({
  data,
  priceLines = [],
  overlays = [],
  showVolume = false,
  height = 380,
  colors = DEFAULT_COLORS,
  showGrid = true,
  onCrosshairMove,
}: {
  data: CandleInput[];
  priceLines?: PriceLineSpec[];
  overlays?: LineOverlay[];
  showVolume?: boolean;
  height?: number;
  colors?: ChartColorProps;
  showGrid?: boolean;
  /** Fires with the hovered candle (or null when the crosshair leaves the
   * chart) — drives a live OHLCV readout in the toolbar above the chart. */
  onCrosshairMove?: (candle: CandleInput | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Removing a series or price line schedules a paint. After chart.remove(),
  // later React cleanups must leave the disposed canvas alone.
  const activeChart = useRef<IChartApi | null>(null);
  const [chart, setChart] = useState<IChartApi | null>(null);
  const [candleSeries, setCandleSeries] = useState<ISeriesApi<"Candlestick"> | null>(null);

  // Mount-only: create the chart and candle series exactly once.
  // Cleanup runs only on unmount — see the architecture note above for
  // why this must never be re-keyed on data/colors/height/showGrid.
  useEffect(() => {
    if (!containerRef.current) return;

    const newChart = createChart(containerRef.current, {
      height,
      layout: { background: { color: "transparent" }, textColor: TEXT_COLOR, attributionLogo: false },
      grid: {
        vertLines: { color: showGrid ? GRID_COLOR : "transparent" },
        horzLines: { color: showGrid ? GRID_COLOR : "transparent" },
      },
      timeScale: { borderColor: BORDER_COLOR },
      rightPriceScale: { borderColor: BORDER_COLOR },
      crosshair: {
        mode: 0,
        vertLine: { color: CROSSHAIR_COLOR, width: 1, style: 3, labelBackgroundColor: "#161616" },
        horzLine: { color: CROSSHAIR_COLOR, width: 1, style: 3, labelBackgroundColor: "#161616" },
      },
    });

    const series = newChart.addSeries(CandlestickSeries, {
      upColor: colors.bullish,
      downColor: colors.bearish,
      borderUpColor: colors.bullish,
      borderDownColor: colors.bearish,
      wickUpColor: colors.bullish,
      wickDownColor: colors.bearish,
    });

    // ResizeObserver notifications are delivered asynchronously and can still be
    // in flight when this effect's cleanup tears the chart down — without this
    // guard, applyOptions() on an already-removed chart throws deep inside
    // lightweight-charts during its next internal paint.
    let disposed = false;
    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const width = entries[0]?.contentRect.width;
      if (width) newChart.applyOptions({ width });
    });
    resizeObserver.observe(containerRef.current);

    activeChart.current = newChart;
    setChart(newChart);
    setCandleSeries(series);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      activeChart.current = null;
      newChart.remove();
      setChart(null);
      setCandleSeries(null);
    };
    // Deliberately empty — height/colors/showGrid are applied to the
    // already-created instance by the effects below, never used to
    // recreate it. See the architecture note above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Data sync: a genuinely new dataset (asset or range change) legitimately
  // resets the zoom via fitContent() — the only effect that does.
  useEffect(() => {
    if (!chart || !candleSeries) return;
    candleSeries.setData(
      data.map((c) => ({
        time: toTime(c.ts),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    chart.timeScale().fitContent();
  }, [chart, candleSeries, data]);

  // Color/grid sync via applyOptions — no recreation, no zoom reset, so a
  // chart-customization change never disturbs the user's current view.
  useEffect(() => {
    if (!chart || !candleSeries) return;
    candleSeries.applyOptions({
      upColor: colors.bullish,
      downColor: colors.bearish,
      borderUpColor: colors.bullish,
      borderDownColor: colors.bearish,
      wickUpColor: colors.bullish,
      wickDownColor: colors.bearish,
    });
    chart.applyOptions({
      grid: {
        vertLines: { color: showGrid ? GRID_COLOR : "transparent" },
        horzLines: { color: showGrid ? GRID_COLOR : "transparent" },
      },
    });
  }, [chart, candleSeries, colors, showGrid]);

  // Height sync via applyOptions — lets a fullscreen toggle resize the
  // chart without tearing it down.
  useEffect(() => {
    if (!chart) return;
    chart.applyOptions({ height });
  }, [chart, height]);

  useEffect(() => {
    if (!candleSeries) return;
    candleSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.05, bottom: showVolume ? 0.22 : 0.05 },
    });
  }, [candleSeries, showVolume]);

  // Volume series: `chart` is now stable across data/color changes (see
  // the architecture note above), so re-adding `data` and `colors` here
  // is safe — it only removes/re-adds the ONE volume series on a
  // still-valid chart, not the whole chart instance.
  useEffect(() => {
    if (!chart || !showVolume) return;

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volumeSeries.setData(
      data
        .filter((c) => c.volume !== undefined)
        .map((c) => ({
          time: toTime(c.ts),
          value: c.volume as number,
          color: volumeColor(c.close >= c.open, colors),
        })),
    );

    return () => {
      if (activeChart.current === chart) chart.removeSeries(volumeSeries);
    };
  }, [chart, showVolume, data, colors]);

  useEffect(() => {
    if (!chart) return;

    const series = overlays.map((overlay) => {
      const lineSeries = chart.addSeries(LineSeries, {
        color: overlay.color,
        lineWidth: overlay.lineWidth ?? 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      lineSeries.setData(
        overlay.data
          .filter((d): d is { ts: string; value: number } => d.value !== null)
          .map((d) => ({ time: toTime(d.ts), value: d.value })),
      );
      return lineSeries;
    });

    return () => {
      if (activeChart.current !== chart) return;
      for (const s of series) chart.removeSeries(s);
    };
  }, [chart, overlays]);

  useEffect(() => {
    if (!chart || !onCrosshairMove) return;

    const byTime = new Map(data.map((c) => [toTime(c.ts), c]));
    const handler = (param: MouseEventParams<Time>) => {
      if (!param.time) {
        onCrosshairMove(null);
        return;
      }
      onCrosshairMove(byTime.get(param.time as UTCTimestamp) ?? null);
    };
    chart.subscribeCrosshairMove(handler);
    return () => {
      if (activeChart.current === chart) chart.unsubscribeCrosshairMove(handler);
    };
  }, [chart, data, onCrosshairMove]);

  useEffect(() => {
    if (!chart || !candleSeries) return;

    const lines = priceLines.map((spec) =>
      candleSeries.createPriceLine({
        price: spec.price,
        color: spec.color,
        lineWidth: 1,
        lineStyle: 2, // dashed
        // Axis labels overlap illegibly once more than ~2 lines are
        // active; a legend below the chart conveys price/title without
        // the canvas-label collision, so axis labels stay off.
        axisLabelVisible: false,
        title: spec.title,
      }),
    );

    return () => {
      if (activeChart.current !== chart) return;
      for (const line of lines) candleSeries.removePriceLine(line);
    };
  }, [chart, candleSeries, priceLines]);

  return <div ref={containerRef} className="w-full" />;
}
