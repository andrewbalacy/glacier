import "./research.css";
import Link from "next/link";
import { ArrowUpRight, BookOpen, ChevronDown, ShieldCheck, Activity } from "lucide-react";
import { ArchitectureDiagram } from "@/components/terminal/architecture-diagram";
import { getIngestionHealth } from "@/lib/api-client";

const methods = [
  ["Trend and momentum", "EMA · RSI · MACD", "The 12 and 26-period exponential averages give recent prices more weight. MACD subtracts the slower average from the faster one. Its histogram measures the gap from the nine-period signal line. RSI compares gains and losses using 14-day Wilder smoothing. All views use up to 720 daily candles including the current UTC day, so zooming preserves the same calculation."],
  ["Volatility and market regime", "ATR · Bollinger Bands", "Bollinger Bands place a two-standard-deviation envelope around a 20-period average. Glacier checks 14-period average true range relative to price first. At or above the 85th percentile of its trailing 60-bar window, volatility takes priority. Otherwise, a trend requires EMA separation above 0.2% of price and a matching five-bar slope in the fast EMA."],
  ["Support and resistance", "Price pivots", "Local highs and lows identify historical turning points. The terminal checks each level against the current price before ranking it. If price falls through previous support, that level appears as breached and may become resistance."],
  ["Liquidity and spread", "Order book depth", "Glacier totals the dollar value of the top 20 bids and asks per side. Imbalance equals the difference divided by the combined value. A reading above 10% indicates bid dominance. The spread in basis points equals the gap between the best ask and bid divided by their midpoint and multiplied by 10,000."],
];

export default async function ResearchPage() {
  const health = await getIngestionHealth().catch(()=>null);
  const coverage = health?.coverage ?? [];
  const total = coverage.length && coverage.every(row=>row.actual_candle_count !== null)
    ? coverage.reduce((sum,row)=>sum+Number(row.actual_candle_count),0) : null;
  return <div className="gl-view research">
    <div className="view-heading">
      <div>
        <span className="eyebrow">Research / Engineering</span>
        <h1>Inside <span>Glacier</span></h1>
        <p>Follow a price from Kraken to the terminal. See how Glacier stores changing market data, checks its integrity and turns it into indicators you can inspect.</p>
      </div>
      <a className="ice-link" href="https://github.com/andrewbalacy/glacier" target="_blank" rel="noopener noreferrer">View source <ArrowUpRight size={16}/></a>
    </div>
    <ArchitectureDiagram/>
    <div className="research-columns">
      <section className="sheet">
        <div className="sheet-title"><h2>Analytical methodology</h2><BookOpen size={19}/></div>
        {methods.map(([title,tag,body],i)=><details key={title} open={i===0}>
          <summary>{title}<span>{tag}</span><ChevronDown size={16}/></summary>
          <p>{body}</p>
        </details>)}
      </section>
      <section className="sheet">
        <div className="sheet-title"><h2>Data integrity</h2><ShieldCheck size={20}/></div>
        <div className="check-list">
          <div><h3>Repeatable writes</h3><p>Replaying a fetch updates a candle in place. A database lock keeps concurrent workers from running the same cycle.</p></div>
          <div><h3>Independent checks</h3><p>Python tests compare EMA, RSI and ATR with independent calculations. Tests also cover pivots, liquidity zones and regime classification.</p></div>
          <div><h3>Visible failures</h3><p>Glacier logs failed requests, checks for missing daily candles and flags ingestion when the last success exceeds the configured threshold.</p></div>
        </div>
      </section>
    </div>
    <section className="sheet research-end">
      <div><h2>Scope and limitations</h2>
        <p>Glacier is an independent, AI-assisted engineering project supporting BTC/USD, ETH/USD and SOL/USD on Kraken. Daily candles follow UTC. The screener compares percentage changes from the first shared close in each window. The latest candle can still change. Order book snapshots show resting liquidity and cannot establish executed volume or predict trades. Glacier provides read-only analysis and has no order execution.</p>
        <p>Database behavior is checked through integration runs. Automated tests cover analytical functions and selected frontend behavior.</p>
      </div>
      <Link href="/system"><span className="readout"><Activity size={16}/> System snapshot <ArrowUpRight size={16}/></span>
        <strong>{total === null ? "Coverage unavailable" : total.toLocaleString("en-US")+" stored candles"}</strong>
        <span className="quiet">{!health ? "Ingestion unavailable" : health.freshness.stale ? "Stale ingestion" : "Fresh ingestion"}{coverage.length ? " · "+coverage.reduce((sum,c)=>sum+c.gap_count,0)+" gaps" : ""}</span>
      </Link>
    </section>
    <div className="research-stack"><span className="eyebrow">Technology</span> Next.js · React · TypeScript · Tailwind CSS · Lightweight Charts · FastAPI · APScheduler · pandas · NumPy · SciPy · PostgreSQL</div>
  </div>;
}
