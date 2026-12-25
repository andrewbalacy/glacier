import type { IngestionHealth } from "@/lib/api-client";

export function ConnectionIndicator({ health }: { health: IngestionHealth | null }) {
  const ok = health !== null && !health.freshness.stale && !health.coverage.some(row => row.stale);
  const dotColor = ok ? "bg-positive" : "bg-negative";
  const label = health === null ? "Kraken: unavailable" : ok ? "Kraken: live" : "Kraken: stale";

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground" title={label}>
      <span className={`size-1.5 shrink-0 rounded-full ${dotColor}`} />
      <span className="hidden font-mono uppercase tracking-wider sm:inline">{label}</span>
    </div>
  );
}
