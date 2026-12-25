"use client";

import { Settings2, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import type { useChartPreferences } from "@/hooks/use-chart-preferences";

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-[13px] text-foreground/90">
      {label}
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs tabular-nums text-foreground/80">{value}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="size-8 cursor-pointer rounded border border-border bg-transparent p-0"
        />
      </span>
    </label>
  );
}

/**
 * Compact chart-customization control. Deliberately flat — direct color
 * pickers plus a reset, not a gallery of named theme presets — per the
 * Phase D brief. Takes its state from the SAME useChartPreferences()
 * instance the chart itself reads (lifted to ChartWorkspace and passed
 * down) rather than calling the hook again here — two independent calls
 * to the hook would each own their own React state, so a change made in
 * this popover would update localStorage but never reach the chart's own
 * (separate) state until the next full remount. Every change applies
 * through CandlestickChart's applyOptions()-based sync effects, so none
 * of it resets the selected asset, viewing range, zoom, or visible
 * window.
 */
export function ChartSettingsPopover({
  prefs,
  updateColor,
  updateIndicatorColor,
  update,
  reset,
}: Pick<
  ReturnType<typeof useChartPreferences>,
  "prefs" | "updateColor" | "updateIndicatorColor" | "update" | "reset"
>) {
  return (
    <Popover>
      <PopoverTrigger
        className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:border-glacier-mid/40 hover:text-glacier-end"
        aria-label="Chart settings"
      >
        <Settings2 className="size-3.5" strokeWidth={1.75} />
      </PopoverTrigger>
      <PopoverContent aria-label="Chart settings" className="flex max-h-[min(85dvh,var(--available-height))] flex-col gap-3 overflow-y-auto">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Chart Settings
          </span>
          <button
            type="button"
            onClick={reset}
            className="flex min-h-8 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-3" strokeWidth={1.75} />
            Reset
          </button>
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <ColorField
            label="Bullish candles"
            value={prefs.colors.bullish}
            onChange={(v) => updateColor("bullish", v)}
          />
          <ColorField
            label="Bearish candles"
            value={prefs.colors.bearish}
            onChange={(v) => updateColor("bearish", v)}
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <ColorField
            label="EMA lines"
            value={prefs.indicatorColors.ema}
            onChange={(v) => updateIndicatorColor("ema", v)}
          />
          <ColorField
            label="Bollinger Bands"
            value={prefs.indicatorColors.bb}
            onChange={(v) => updateIndicatorColor("bb", v)}
          />
          <ColorField
            label="Support/Resistance"
            value={prefs.indicatorColors.sr}
            onChange={(v) => updateIndicatorColor("sr", v)}
          />
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3 text-[13px] text-foreground/90">
          Grid lines
          <Switch
            aria-label="Grid lines"
            checked={prefs.showGrid}
            onCheckedChange={(checked) => update({ showGrid: checked })}
          />
        </div>

        <div className="border-t border-border pt-3">
          <div className="flex items-center justify-between text-[13px] text-foreground/90">
            Support/Resistance opacity
            <span className="font-mono text-xs tabular-nums text-foreground/80">
              {Math.round(prefs.srOpacity * 100)}%
            </span>
          </div>
          <Slider
            aria-label="Support and resistance opacity"
            className="mt-1"
            min={0}
            max={1}
            step={0.05}
            value={prefs.srOpacity}
            onValueChange={(v) => update({ srOpacity: v })}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
