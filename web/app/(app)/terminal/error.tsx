"use client";

import { EmptyState } from "@/components/terminal/empty-state";

export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        title="Failed to load dashboard data"
        description="The market data service is temporarily unavailable. This is a client-side error boundary — a provider or database outage surfaces the same state in production."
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
