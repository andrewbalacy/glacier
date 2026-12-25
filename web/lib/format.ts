export function formatAgo(seconds: number | null): string {
  if (seconds === null) return "never";
  if (seconds < 60) return `${Math.floor(seconds)}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

/** Same relative-time formatting as formatAgo(), from a raw ISO timestamp
 * rather than a pre-computed seconds-elapsed figure — for backend fields
 * that return a timestamp directly (e.g. `heartbeat_at`, `last_checked_at`). */
export function formatTimestampAgo(iso: string | null): string {
  if (!iso) return "never";
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 0) return "just now";
  return formatAgo(seconds);
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value < 10 ? 4 : 2,
    maximumFractionDigits: value < 10 ? 4 : 2,
  }).format(value);
}

/**
 * For price *deltas* (change amounts), not absolute prices — always 2
 * decimals regardless of magnitude. formatPrice intentionally shows 4
 * decimals under $10 for absolute prices (meaningful precision on a
 * sub-$10 asset's actual price), but applying that same rule to a
 * change amount reads oddly ("+$5.2341") where a flat 2 decimals is
 * what's expected for a dollar figure.
 */
export function formatPriceChange(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatCompactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Kraken's OHLC `volume` field is traded size in the base asset (e.g.
 * BTC), not USD notional — there's no stored USD-volume figure to
 * format as currency. Pair this with the base asset symbol, not a $.
 */
export function formatCompactAssetUnits(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}
