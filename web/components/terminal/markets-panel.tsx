import Link from "next/link";
import { AssetIcon } from "@/components/terminal/asset-icon";
import { formatPrice, formatPct } from "@/lib/format";
import type { AssetSummary } from "@/lib/api-client";

export function MarketsPanel({ assets, activeSymbol, tf }: {
  assets: AssetSummary[];
  activeSymbol: string;
  tf: number;
}) {
  return (
    <nav aria-label="Select market">
      {assets.map(asset => (
        <Link key={asset.symbol} scroll={false} href={`/terminal?symbol=${asset.symbol}&tf=${tf}`}
          aria-current={asset.symbol === activeSymbol ? "true" : undefined}>
          <AssetIcon symbol={asset.symbol} size={25} />
          <strong>{asset.symbol.split("-")[0]}<span> / USD</span></strong>
          <span className="desk-price">{formatPrice(asset.price)}</span>
          <span title="Day change since 00:00 UTC" className={asset.change_pct_24h >= 0 ? "text-positive" : "text-negative"}>
            {formatPct(asset.change_pct_24h)}
          </span>
          {asset.is_demo && <span>DEMO DATA</span>}
        </Link>
      ))}
    </nav>
  );
}
