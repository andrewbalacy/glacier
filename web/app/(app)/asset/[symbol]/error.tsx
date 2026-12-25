"use client";

import { EmptyState } from "@/components/terminal/empty-state";

export default function AssetError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        title="Failed to load asset data"
        description="Something went wrong rendering this page. This could be a provider/database outage or a client-side rendering error — we never paper over it with fabricated data."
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
