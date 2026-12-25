import { Badge } from "@/components/ui/badge";

export function SourceBadge({ isDemo }: { isDemo: boolean }) {
  if (isDemo) {
    return (
      <Badge
        variant="outline"
        className="border-amber-700/40 bg-amber-500/10 text-amber-400 text-[10px] font-mono uppercase tracking-wider"
      >
        Demo Data
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-market-up/40 bg-market-up/10 text-market-up text-[10px] font-mono uppercase tracking-wider"
    >
      Live · Kraken
    </Badge>
  );
}
