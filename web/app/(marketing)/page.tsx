import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChartCandlestick, Layers, Activity } from "lucide-react";
import { MarketPulse } from "@/components/marketing/market-pulse";

const features = [
  { title: "Market Data", icon: ChartCandlestick, href: "/markets",
    copy: "Compare price, volume and daily ranges across Bitcoin, Ethereum, and Solana." },
  { title: "Liquidity Intelligence", icon: Layers, href: "/terminal#liquidity",
    copy: "See where orders cluster and how much depth sits on each side of the spread." },
  { title: "Technical Analytics", icon: Activity, href: "/terminal#analytics",
    copy: "Read momentum and volatility alongside key support and resistance levels." },
];

export default function HomePage() {
  return (
    <>
      <section className="gl-hero">
        <div className="gl-scene">
          <Image src="/glacier-night.png" alt="" fill preload sizes="(max-width: 760px) 146vw, min(90vw, 2400px)" />
        </div>
        <div className="gl-arc" aria-hidden="true" />
        <div className="gl-width">
          <div className="gl-label">Digital asset market intelligence</div>
          <h1>See beyond price.<br /><span>Understand the market.</span></h1>
          <p>Explore Bitcoin, Ethereum, and Solana with live prices, order book depth and technical indicators.</p>
          <div className="gl-actions">
            <Link href="/terminal">Launch Terminal <ArrowRight size={19} /></Link>
            <Link href="/markets">View Markets <ArrowUpRight size={17} /></Link>
          </div>
        </div>
      </section>
      <div className="gl-width">
        <MarketPulse />
        <section className="gl-features" aria-label="Explore Glacier">
          {features.map(({ title, icon: Icon, href, copy }) => (
            <Link key={title} href={href}>
              <Icon size={29} strokeWidth={1.5} />
              <h2>{title} <ArrowUpRight size={17} /></h2>
              <p>{copy}</p>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
