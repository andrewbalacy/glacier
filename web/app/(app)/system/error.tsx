"use client";

import { EmptyState } from "@/components/terminal/empty-state";

export default function SystemError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        title="Failed to load system status"
        description="The infrastructure health service is temporarily unavailable. This surfaces a real failure — never fabricated metrics."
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
