"use client";

import { EmptyState } from "@/components/terminal/empty-state";

export default function MarketsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        title="Failed to load market data"
        description="The market data service is temporarily unavailable. This surfaces a real provider or database failure — never fabricated data."
      />
      <button
        onClick={reset}
        className="self-start rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        Retry
      </button>
    </div>
  );
}
