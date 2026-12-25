"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TopNav({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <nav id="home-links" data-open={open} aria-label="Primary">
      {["Terminal", "Markets", "Research", "System"].map(label => {
        const href = "/" + label.toLowerCase();
        const active = pathname === href || (href === "/terminal" && pathname.startsWith("/asset/"));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={onNavigate}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
