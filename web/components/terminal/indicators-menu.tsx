"use client";

import { FunctionSquare, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ChartPreferences } from "@/lib/chart-theme";

type ToggleKey = keyof ChartPreferences["indicators"];

const TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: "ema", label: "EMA 12 / 26" },
  { key: "bb", label: "Bollinger Bands" },
  { key: "sr", label: "Support / Resistance" },
  { key: "zones", label: "Liquidity Zones" },
  { key: "volume", label: "Volume" },
];

export function IndicatorsMenu({
  active,
  onToggle,
}: {
  active: ChartPreferences["indicators"];
  onToggle: (key: ToggleKey) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger aria-label="Indicators" className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-glacier-mid/40 hover:text-glacier-end">
        <FunctionSquare className="size-3.5" strokeWidth={1.75} />
        <span className="indicator-label">Indicators</span>
      </PopoverTrigger>
      <PopoverContent aria-label="Chart indicators" className="w-60 gap-1 p-1.5">
        {TOGGLES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => onToggle(key)}
            aria-pressed={active[key]}
            className="flex w-full items-center justify-between rounded-md px-2.5 min-h-10 text-left text-[13px] text-foreground/90 aria-pressed:bg-glacier-mid/10 aria-pressed:text-glacier-end focus-visible:ring-2 focus-visible:ring-glacier-mid transition-colors hover:bg-accent"
          >
            {label}
            <Check
              className={`size-3.5 shrink-0 ${active[key] ? "text-glacier-end" : "text-transparent"}`}
              strokeWidth={2}
            />
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
