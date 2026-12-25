"use client";

import { useState } from "react";
import { ChartCandlestick, Database, Radio, Workflow, Binary, ArrowRight } from "lucide-react";

const stages = [
  { icon: Radio, name: "Kraken", role: "Source", tech: "Public REST", title: "Two views of the same market",
    body: "Kraken supplies daily candles and snapshots of resting orders. The current candle changes throughout the UTC day. Each order book captures one instant.",
    refs: ["/OHLC", "/Depth"] },
  { icon: Workflow, name: "APScheduler", role: "Ingestion", tech: "Python", title: "One writer per cycle",
    body: "A scheduled worker acquires a PostgreSQL lock before polling active markets. It normalizes timestamps, calculates depth metrics and records each fetch attempt, including failures.",
    refs: ["ingestion_lock", "data_fetch_log"] },
  { icon: Database, name: "PostgreSQL", role: "Storage", tech: "Supabase", title: "Why candles and snapshots are stored differently",
    body: "Repeated polls update the same daily candle for each provider and asset. Each order book is a distinct observation, so Glacier appends a snapshot and keeps its timestamp.",
    refs: ["SQLAlchemy Core", "SQL migrations"] },
  { icon: Binary, name: "FastAPI", role: "Analysis", tech: "pandas · SciPy", title: "Consistent daily calculations",
    body: "The API computes from up to 720 daily candles, including the forming candle. The range selector trims the displayed series. Python functions compute indicators, pivots and market regime. Missing warm-up values reach the client as nulls.",
    refs: ["/analytics", "/ohlcv", "/depth"] },
  { icon: ChartCandlestick, name: "Next.js", role: "Interface", tech: "TypeScript", title: "One dataset across multiple views",
    body: "Server components request the market data. Interactive charts run in the browser, where display preferences stay local. The terminal and asset pages share the same analytical workspace.",
    refs: ["React", "Lightweight Charts"] },
];

export function ArchitectureDiagram() {
  const [selected,setSelected] = useState(0);
  const stage = stages[selected];
  return <section className="sheet blueprint">
    <div className="sheet-title"><h2>System architecture</h2><span className="quiet">Select a stage to explore the data flow</span></div>
    <div className="flow-line">
      {stages.map(({name,tech,role,icon:Icon},i) => <button key={name} aria-pressed={selected===i}
        aria-controls="stage-detail" onClick={()=>setSelected(i)}>
        <span className="eyebrow">0{i+1} / {role}</span>
        <span className="stage-glyph"><Icon size={29} strokeWidth={1.45}/></span>
        <strong>{name}</strong><span className="quiet">{tech}</span>
        {i<stages.length-1 && <ArrowRight className="pipe" size={18}/>}
      </button>)}
    </div>
    <div id="stage-detail" aria-live="polite">
      <div><h3>{stage.title}</h3><p>{stage.body}</p></div>
      <div>{stage.refs.map(ref=><code key={ref}>{ref}</code>)}</div>
    </div>
  </section>;
}
