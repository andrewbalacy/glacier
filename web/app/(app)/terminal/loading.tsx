import { Skeleton } from "@/components/ui/skeleton";

export default function TerminalLoading() {
  return (
    <div className="gl-terminal" role="status" aria-label="Loading terminal">
      <Skeleton className="h-14 w-full max-w-2xl bg-panel" />
      <div className="desk-main">
        <Skeleton className="h-[55vh] bg-panel" />
        <Skeleton className="h-[55vh] bg-panel" />
      </div>
      <div className="desk-stats">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full bg-panel" />
        ))}
      </div>
    </div>
  );
}
