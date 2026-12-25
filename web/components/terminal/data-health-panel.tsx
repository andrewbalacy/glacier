import Link from "next/link";
import { Activity, ChevronRight } from "lucide-react";
import type { IngestionHealth } from "@/lib/api-client";
import { formatAgo } from "@/lib/format";

export function DataHealthPanel({ health }: { health: IngestionHealth | null }) {
  const gaps = health?.coverage.reduce((sum, row) => sum + row.gap_count, 0);
  return (
    <Link className="desk-health" href="/system">
      <Activity size={16} />
      {!health ? "Feed unavailable" : (
        <>
          <span>{health.coverage.some(row=>row.stale) ? "Stale market data" : `${health.freshness.stale ? "Stale" : "Updated"} ${formatAgo(health.freshness.seconds_since_last_success)}`}</span>
          <span>{gaps} coverage {gaps === 1 ? "gap" : "gaps"}</span>
        </>
      )}
      <ChevronRight size={14} />
    </Link>
  );
}
