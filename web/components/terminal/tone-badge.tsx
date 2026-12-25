import type { IntelligenceTone } from "@/lib/market-intelligence";

const TONE_CLASS: Record<IntelligenceTone, string> = {
  up: "bg-positive/15 text-positive",
  down: "bg-negative/15 text-negative",
  neutral: "bg-muted text-muted-foreground",
  warn: "bg-volatility/15 text-volatility",
};

export function ToneBadge({ label, tone }: { label: string; tone: IntelligenceTone }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-mono font-medium uppercase tracking-wide ${TONE_CLASS[tone]}`}
    >
      {label}
    </span>
  );
}
