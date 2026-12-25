import Link from "next/link";

const OPTIONS = [
  { label: "30D", value: 30 },
  { label: "90D", value: 90 },
  { label: "180D", value: 180 },
  { label: "Max", value: 720 },
] as const;

/**
 * Historical-range control shared by `/terminal` (query-param based,
 * `?symbol=&tf=`) and `/asset/[symbol]` (path-based, `/asset/SYM?tf=`) —
 * a single `hrefFor` callback lets each route build its own URL while
 * sharing identical options, parsing, and active-state styling.
 */
export function RangeSelector({ active, hrefFor }: { active: number; hrefFor: (value: number) => string }) {
  return (
    <div className="flex gap-1">
      {OPTIONS.map((opt) => (
        <Link
          key={opt.value}
          aria-current={active === opt.value ? "true" : undefined}
          href={hrefFor(opt.value)}
          className={`rounded-md border px-2 py-1 text-[11px] font-mono uppercase tracking-wide transition-colors ${
            active === opt.value
              ? "border-glacier-mid/50 bg-glacier-mid/10 text-glacier-end"
              : "border-border text-muted-foreground hover:border-glacier-mid/40 hover:text-glacier-end"
          }`}
        >
          {opt.label}
        </Link>
      ))}
    </div>
  );
}

export function parseRange(raw: string | undefined): number {
  const allowed = OPTIONS.map((o) => o.value);
  const parsed = Number(raw);
  return (allowed as readonly number[]).includes(parsed) ? parsed : 180;
}

const SUPPORTED_SYMBOLS = ["BTC-USD", "ETH-USD", "SOL-USD"] as const;

export function parseTerminalSymbol(raw: string | undefined): string {
  return (SUPPORTED_SYMBOLS as readonly string[]).includes(raw ?? "") ? (raw as string) : "BTC-USD";
}
