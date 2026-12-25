import "../../terminal/terminal.css";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { ApiError, getMarket } from "@/lib/api-client";
import { AssetWorkspace } from "@/components/terminal/asset-workspace";
import { EmptyState } from "@/components/terminal/empty-state";
import { parseRange } from "@/components/terminal/range-selector";
import { formatTimestampAgo } from "@/lib/format";

export default async function AssetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<{ tf?: string }>;
}) {
  const { symbol } = await params;
  const { tf } = await searchParams;
  const range = parseRange(tf);

  let asset;
  try {
    asset = await getMarket(symbol);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          title={`No data for "${symbol}"`}
          description="Check Markets for available pairs. If this symbol was just added, ingestion may not have completed its first run yet."
        />
      );
    }
    throw err; // anything else (503, network) surfaces via error.tsx
  }

  return (
    <div className="gl-terminal">
      <div className="asset-path">
        <div>
          <Link href="/markets">Markets</Link><ChevronRight size={15} />
          <h1>{asset.name}</h1>
          {asset.is_demo && <strong className="text-volatility">Demo data</strong>}
        </div>
        <span>Daily candle · {asset.as_of.slice(0,10)} UTC · Ingested {formatTimestampAgo(asset.ingested_at)}</span>
        <Link className="ice-link" href={`/terminal?symbol=${asset.symbol}&tf=${range}`}>
          Open in Terminal <ArrowUpRight size={16} />
        </Link>
      </div>
      <AssetWorkspace asset={asset} range={range} direct />
    </div>
  );
}
