import Link from "next/link";
import { ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border px-4 py-4 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-[11px] text-muted-foreground sm:flex-row">
        <div>
          Designed and developed by{" "}
          <a
            href="https://abalacy.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground/80 hover:text-foreground"
          >
            Andrew Balacy
          </a>{" "}
          · Est. 2026 · Brick by brick.
        </div>
        <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-2">
          <a className="text-foreground/80 hover:text-foreground" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
            TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.
          </a>
          <Link href="/research" className="text-foreground/80 hover:text-foreground">
            Research
          </Link>
          <Link href="/system" className="text-foreground/80 hover:text-foreground">
            System
          </Link>
          <a
            href="https://github.com/andrewbalacy/glacier"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-foreground/80 hover:text-foreground"
          >
            <ExternalLink className="size-3.5" strokeWidth={1.75} />
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
