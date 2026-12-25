"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { TopNav } from "@/components/terminal/top-nav";
import "@/app/(marketing)/home.css";
import { Logo } from "@/components/brand/logo";

export function MarketingNav({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="gl-nav" onKeyDown={event => {
      if (event.key === "Escape") {
        setOpen(false);
        event.currentTarget.querySelector("button")?.focus();
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <div className="gl-width">
        <Link href="/" onClick={() => setOpen(false)}><Logo height={88} /></Link>
        <button aria-expanded={open} aria-controls="home-links" aria-label="Toggle navigation"
          onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        <TopNav open={open} onNavigate={() => setOpen(false)} />
        {children ?? <Link className="gl-outline" href="/terminal">Launch Terminal <ArrowUpRight size={16} /></Link>}
      </div>
    </header>
  );
}
