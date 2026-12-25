import { CryptoIcon, type CryptoSymbol } from "@/components/brand/crypto-icons";

// Extensible per-asset identity: logomark + color + atmosphere gradient
// class, keyed by canonical symbol. Adding a future asset means adding
// one entry here, not touching any component that renders it.
export const ASSET_IDENTITY: Record<
  string,
  { crypto: CryptoSymbol; color: string; glow: string; atmosphere: string }
> = {
  "BTC-USD": {
    crypto: "BTC",
    color: "#F7931A",
    glow: "rgba(247,147,26,0.14)",
    atmosphere: "gradient-atmosphere-btc",
  },
  "ETH-USD": {
    crypto: "ETH",
    color: "#627EEA",
    glow: "rgba(98,126,234,0.14)",
    atmosphere: "gradient-atmosphere-eth",
  },
  "SOL-USD": {
    crypto: "SOL",
    color: "#9945FF",
    glow: "rgba(153,69,255,0.14)",
    atmosphere: "gradient-atmosphere-sol",
  },
};

const FALLBACK_IDENTITY: { crypto: CryptoSymbol | undefined; color: string; glow: string; atmosphere: string } = {
  crypto: undefined,
  color: "#A1A1AA",
  glow: "rgba(161,161,170,0.12)",
  atmosphere: "",
};

export function getAssetIdentity(symbol: string) {
  return ASSET_IDENTITY[symbol] ?? FALLBACK_IDENTITY;
}

export function AssetIcon({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const identity = ASSET_IDENTITY[symbol];
  if (!identity) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground"
        style={{ width: size, height: size, fontSize: size * 0.4 }}
        aria-hidden
      >
        {symbol[0] ?? "?"}
      </span>
    );
  }
  return <CryptoIcon symbol={identity.crypto} size={size} />;
}
