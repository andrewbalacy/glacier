// Regression tests for the chart lifecycle. The original production bug:
// switching the asset page's historical range (a `data` prop change on an
// already-mounted chart, with volume on — the default) threw "Value is
// null" deep inside lightweight-charts and crashed to the error boundary.
// Root cause: the volume effect depended directly on `data`, so it re-ran
// in the same React commit as the base effect's teardown, calling
// `candleSeries.priceScale()` on an already-disposed series.
//
// Phase D follow-up: the fix above stopped the crash, but production
// testing still showed a non-fatal "Object is disposed" exception from
// fancy-canvas (a lightweight-charts dependency) during rapid range
// switching — traced to the chart being destroyed and recreated on every
// data change, each cycle being another chance for a late internal
// resize/paint callback to touch the just-disposed canvas binding. The
// fix: the chart/candle series are now created ONCE per mount and never
// torn down for a data, color, grid, or height change — only `setData()`/
// `applyOptions()` on the same instance. The tests below assert that
// directly (`createChart`/`remove` call counts), not just "doesn't throw".
//
// The mock below models the disposal semantics that matter: a series
// created from a chart that's since been `.remove()`'d throws when a
// data/price-scale method is called on it, same as the real library.
// Everything else is a no-op stub.
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CandlestickChart, type CandleInput } from "./candlestick-chart";

const createChartCalls = vi.fn();
const removeCalls = vi.fn();
const lateCleanup = vi.fn();

vi.mock("lightweight-charts", () => {
  class FakeSeries {
    constructor(private chart: FakeChart) {}
    private assertAlive() {
      if (this.chart.disposed) {
        throw new Error("Value is null");
      }
    }
    setData() {
      this.assertAlive();
    }
    applyOptions() {
      this.assertAlive();
    }
    priceScale() {
      this.assertAlive();
      return { applyOptions: () => {} };
    }
    createPriceLine() {
      this.assertAlive();
      return {};
    }
    removePriceLine() {
      if (this.chart.disposed) lateCleanup();
    }
  }

  class FakeChart {
    disposed = false;
    addSeries() {
      if (this.disposed) throw new Error("Value is null");
      return new FakeSeries(this);
    }
    removeSeries() {
      if (this.disposed) lateCleanup();
    }
    remove() {
      this.disposed = true;
      removeCalls();
    }
    timeScale() {
      return { fitContent: () => {} };
    }
    applyOptions() {}
  }

  return {
    createChart: () => {
      createChartCalls();
      return new FakeChart();
    },
    CandlestickSeries: "CandlestickSeries",
    HistogramSeries: "HistogramSeries",
    LineSeries: "LineSeries",
  };
});

afterEach(() => {
  createChartCalls.mockClear();
  removeCalls.mockClear();
  lateCleanup.mockClear();
  cleanup();
});

function candles(n: number, startPrice = 100): CandleInput[] {
  return Array.from({ length: n }, (_, i) => ({
    ts: new Date(2026, 0, i + 1).toISOString(),
    open: startPrice + i,
    high: startPrice + i + 2,
    low: startPrice + i - 2,
    close: startPrice + i + 1,
    volume: 10 + i,
  }));
}

describe("CandlestickChart — historical range switch", () => {
  it("does not throw when data changes on an already-mounted chart with volume on", () => {
    const { rerender } = render(<CandlestickChart data={candles(30)} showVolume />);

    // Simulates clicking 90D (or any other range) after the chart is
    // already showing 30D — a `data` prop change on a mounted instance,
    // which is exactly what a fresh page load never exercises.
    expect(() => rerender(<CandlestickChart data={candles(90)} showVolume />)).not.toThrow();
    expect(() => rerender(<CandlestickChart data={candles(180)} showVolume />)).not.toThrow();
  });

  it("survives rapid consecutive range switches", () => {
    const { rerender } = render(<CandlestickChart data={candles(30)} showVolume />);

    for (const n of [90, 30, 180, 720, 30, 90]) {
      expect(() => rerender(<CandlestickChart data={candles(n)} showVolume />)).not.toThrow();
    }
  });
});

describe("CandlestickChart — chart lifecycle (Phase D)", () => {
  it("creates the underlying chart exactly once across rapid data changes", () => {
    const { rerender } = render(<CandlestickChart data={candles(30)} showVolume />);
    expect(createChartCalls).toHaveBeenCalledTimes(1);

    for (const n of [90, 30, 180, 720]) {
      rerender(<CandlestickChart data={candles(n)} showVolume />);
    }

    // The whole point of the Phase D fix: a data/range change must never
    // destroy and recreate the chart — only `setData()` on the same
    // instance. Fewer create/remove cycles means fewer chances for the
    // fancy-canvas internal disposal race to fire.
    expect(createChartCalls).toHaveBeenCalledTimes(1);
    expect(removeCalls).not.toHaveBeenCalled();
  });

  it("does not recreate the chart when colors or grid visibility change", () => {
    const { rerender } = render(
      <CandlestickChart data={candles(30)} colors={{ bullish: "#22C55E", bearish: "#EF4444" }} showGrid />,
    );
    expect(createChartCalls).toHaveBeenCalledTimes(1);

    rerender(
      <CandlestickChart data={candles(30)} colors={{ bullish: "#A5D8F3", bearish: "#456A91" }} showGrid />,
    );
    rerender(
      <CandlestickChart
        data={candles(30)}
        colors={{ bullish: "#A5D8F3", bearish: "#456A91" }}
        showGrid={false}
      />,
    );

    expect(createChartCalls).toHaveBeenCalledTimes(1);
    expect(removeCalls).not.toHaveBeenCalled();
  });

  it("does not recreate the chart when the asset/data changes while volume is toggled", () => {
    const { rerender } = render(<CandlestickChart data={candles(30)} showVolume />);

    // Simulates switching BTC -> ETH (new `data` reference) immediately
    // followed by toggling the volume pane off and back on.
    rerender(<CandlestickChart data={candles(45, 2000)} showVolume />);
    rerender(<CandlestickChart data={candles(45, 2000)} showVolume={false} />);
    rerender(<CandlestickChart data={candles(45, 2000)} showVolume />);

    expect(createChartCalls).toHaveBeenCalledTimes(1);
    expect(removeCalls).not.toHaveBeenCalled();
  });

  it("skips series and price line cleanup on a removed chart", () => {
    const { unmount } = render(
      <CandlestickChart data={candles(30)} showVolume priceLines={[{ price: 125, color: "#abcdef", title: "Support" }]} />
    );
    unmount();
    expect(lateCleanup).not.toHaveBeenCalled();
  });

  it("removes the chart exactly once on unmount", () => {
    const { unmount } = render(<CandlestickChart data={candles(30)} showVolume />);
    expect(removeCalls).not.toHaveBeenCalled();
    unmount();
    expect(removeCalls).toHaveBeenCalledTimes(1);
  });
});
