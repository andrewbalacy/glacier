import { cn } from "@/lib/utils";
import { formatPct, formatPriceChange } from "@/lib/format";

export function PriceChange({
  changeAbs,
  changePct,
  className,
}: {
  changeAbs: number;
  changePct: number;
  className?: string;
}) {
  const isUp = changePct >= 0;
  return (
    <span
      className={cn(
        "font-mono tabular-nums text-sm",
        isUp ? "text-market-up" : "text-market-down",
        className,
      )}
    >
      {isUp ? "+" : ""}
      {formatPriceChange(changeAbs)} ({formatPct(changePct)})
    </span>
  );
}
