import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  valueClassName,
  sub,
  info,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  sub?: React.ReactNode;
  info?: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-border bg-panel px-4 py-3">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
        {info}
      </div>
      <div className={cn("mt-1 font-mono tabular-nums text-xl", valueClassName)}>{value}</div>
      {sub ? <div className="mt-1 text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}
