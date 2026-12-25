"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight, ChartCandlestick } from "lucide-react";
import type { AssetSummary } from "@/lib/api-client";
import { compareCloses, type Close } from "@/lib/compare-closes";
import { formatPrice, formatPct, formatCompactAssetUnits, formatCompactUsd } from "@/lib/format";
import { AssetIcon, getAssetIdentity } from "./asset-icon";
import { Sparkline } from "./sparkline";
import { InfoTooltip } from "./info-tooltip";

type Row = {
  asset: AssetSummary;
  closes: Close[];
  rsi: number | null;
  stale: boolean | null;
  book: { bid: number; ask: number; spread: number; imbalance: number } | null;
};
const fields = {
  Asset: (r: Row) => r.asset.symbol,
  Price: (r: Row) => r.asset.price,
  "Day change": (r: Row) => r.asset.change_pct_24h,
  "RSI (14)": (r: Row) => r.rsi,
  Spread: (r: Row) => r.book?.spread ?? null,
};
type Field = keyof typeof fields;
const keys = Object.keys(fields) as Field[];
const ink = (x: number) => x > 0 ? "text-positive" : x < 0 ? "text-negative" : "";

export function Screener({ rows }: { rows: Row[] }) {
  const [field,setField] = useState<Field>("Asset");
  const [asc,setAsc] = useState(true);
  const ordered = [...rows].sort((a,b) => {
    const x = fields[field](a), y = fields[field](b);
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (x > y ? 1 : x < y ? -1 : 0) * (asc ? 1 : -1);
  });
  function sort(key: Field) {
    setField(key);
    setAsc(key === field ? !asc : key === "Asset");
  }
  function heading(key: Field) {
    const Icon = key !== field ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return <th aria-sort={key !== field ? "none" : asc ? "ascending" : "descending"}>
      <button onClick={() => sort(key)}>{key}<Icon size={13}/></button>
    </th>;
  }
  return <>
    <section className="sheet">
      <div className="sheet-title">
        <h2>Market screener <span className="quiet mono">/ {rows.length}</span></h2>
        <div className="screen-sort">
          <select aria-label="Sort by" value={field} onChange={e => sort(e.target.value as Field)}>
            {keys.map(k => <option key={k}>{k}</option>)}
          </select>
          <button aria-label={asc ? "Sort descending" : "Sort ascending"} onClick={() => sort(field)}>{asc ? <ArrowUp size={16}/> : <ArrowDown size={16}/>}</button>
        </div>
        <span className="screen-help quiet">Select an asset for detailed analysis</span>
      </div>
      <table className="screener" aria-label="Kraken spot markets">
        <thead><tr>{heading("Asset")}{heading("Price")}{heading("Day change")}<th>30D trend</th>
          <th>Day low / high</th><th>Day volume</th>{heading("RSI (14)")}{heading("Spread")}<th>Terminal</th>
        </tr></thead>
        <tbody>{ordered.map(({asset:a,closes,rsi,book,stale}) => {
          const base = a.symbol.split("-")[0];
          const points = closes.slice(-30).map(c => c.close);
          return <tr key={a.symbol}>
            <td><Link className="instrument" href={`/asset/${a.symbol}`}>
              <AssetIcon symbol={a.symbol} size={36}/><span>{a.name}<small>{base} / USD</small></span><ArrowUpRight size={14}/>
            </Link>{(a.is_demo || stale !== false) && <small className="text-volatility">{a.is_demo ? "Demo data" : stale ? "Stale" : "Freshness unknown"}</small>}</td>
            <td>{formatPrice(a.price)}<time dateTime={a.ingested_at}>{new Date(a.ingested_at).toISOString().slice(11,19)} UTC</time></td>
            <td data-label="Day change" className={ink(a.change_pct_24h)}>{formatPct(a.change_pct_24h)}</td>
            <td data-label="30D trend">{points.length > 1 ? <Sparkline values={points} width={112} height={34} className="ml-auto overflow-visible" gradientId={base} fillColor={points.at(-1)! >= points[0] ? "#22c55e" : "#ef4444"}/> : "N/A"}</td>
            <td data-label="Day low / high">{formatPrice(a.low_24h)}<br/>{formatPrice(a.high_24h)}</td>
            <td data-label="Day volume">{formatCompactAssetUnits(a.volume_24h)} {base}</td>
            <td data-label="RSI (14)" className={rsi !== null && (rsi >= 70 || rsi <= 30) ? "text-volatility" : ""}>{rsi?.toFixed(1) ?? "N/A"}</td>
            <td data-label="Spread">{book ? book.spread.toFixed(2) + " bps" : "N/A"}</td>
            <td><Link href={`/terminal?symbol=${a.symbol}`} aria-label={`Open ${base} in Terminal`}><ChartCandlestick size={18}/><span>Terminal</span></Link></td>
          </tr>;
        })}</tbody>
      </table>
    </section>
    <div className="split">
      <Comparison rows={rows}/>
      <section className="sheet">
        <div className="sheet-title"><h2>Order book balance</h2><InfoTooltip label="Order book balance">USD value of bids and asks across the top 20 levels on each side. Imbalance divides the difference by the total.</InfoTooltip></div>
        {rows.map(({asset,book}) => <div className="book-row" key={asset.symbol}>
          <div className="flex justify-between"><span className="instrument"><AssetIcon symbol={asset.symbol} size={22}/>{asset.symbol.split("-")[0]}</span>
          {book && <span className={"mono " + (Math.abs(book.imbalance) > 0.1 ? ink(book.imbalance) : "")}>{formatPct(book.imbalance*100)}</span>}</div>
          {book && book.bid + book.ask > 0 ? <>
            <div className="book-line"><div style={{width:100*book.bid/(book.bid+book.ask)+"%"}}/></div>
            <div className="flex justify-between quiet"><span>Bids <b>{formatCompactUsd(book.bid)}</b></span><span>Asks <b>{formatCompactUsd(book.ask)}</b></span></div>
          </> : <p>Depth unavailable</p>}
        </div>)}
      </section>
    </div>
  </>;
}

function Comparison({rows}: {rows: Row[]}) {
  const [days,setDays] = useState(30);
  const [cursor,setCursor] = useState<number | null>(null);
  const data = compareCloses(rows.map(row => row.closes),days);
  const index = Math.min(cursor ?? data.length-1,data.length-1);
  const values = data.flatMap(point => point.values);
  const min = Math.min(0,...values), max = Math.max(0,...values);
  const x = (date: string) => 100*(Date.parse(date)-Date.parse(data[0].date))/(Date.parse(data.at(-1)!.date)-Date.parse(data[0].date));
  const y = (n: number) => 96 - 92*(n-min)/(max-min || 1);
  const colors = rows.map(({asset}) => getAssetIdentity(asset.symbol).color);
  return <section className="sheet">
    <div className="sheet-title"><h2>Relative performance</h2>
      <div className="compare-range">{[7,30,90].map(d => <button key={d} aria-pressed={d===days} onClick={()=>{setDays(d);setCursor(null)}}>{d}D</button>)}</div>
    </div>
    {data.length < 2 || rows.length < 2 ? <p className="p-5">Comparison requires overlapping daily closes for the available markets.</p> :
    <div className="comparison">
      <div className="flex flex-wrap gap-4 mono">{rows.map(({asset},i) => <span key={asset.symbol} data-pair={asset.symbol} style={{color:`color-mix(in srgb, ${colors[i]} 68%, white)`}}>{asset.symbol.split("-")[0]} {formatPct(data[index].values[i])}</span>)}<time className="ml-auto">{data[index].date}</time></div>
      <div className="return-chart">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {rows.map(({asset},i) => <polyline key={asset.symbol} points={data.map(p => x(p.date)+","+y(p.values[i])).join(" ")} stroke={colors[i]} strokeDasharray={asset.symbol === "SOL-USD" ? "7 3" : undefined} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke"/>)}
          <line x1={x(data[index].date)} x2={x(data[index].date)} y1="0" y2="100" stroke="#90c9e980" vectorEffect="non-scaling-stroke"/>
        </svg>
        {[max,...(max===min?[]:[(min+max)/2,min])].map(v=><span key={v} style={{top:y(v)+"%"}}>{v.toFixed(1)}%</span>)}
        {data[index].values.map((value,i)=><i key={rows[i].asset.symbol} className="chart-point" style={{top:y(value)+"%",left:x(data[index].date)+"%",background:colors[i]}}/>)}
        <input aria-label="Compare daily closes" aria-valuetext={data[index].date+" "+rows.map(({asset},i)=>asset.symbol+" "+formatPct(data[index].values[i])).join(", ")}
          type="range" min={0} max={data.length-1} value={index} onChange={e=>setCursor(Number(e.target.value))}
          onPointerMove={e=>{if(e.pointerType==="mouse"){const r=e.currentTarget.getBoundingClientRect();const pos=100*(e.clientX-r.left)/r.width;setCursor(data.reduce((best,p,i)=>Math.abs(x(p.date)-pos)<Math.abs(x(data[best].date)-pos)?i:best,0))}}}
          onBlur={()=>setCursor(null)}
          onPointerLeave={e=>{if(e.pointerType==="mouse") setCursor(null)}}/>
      </div>
      <p className="quiet">Change since <time>{data[0].date}</time> · Shared daily closes, UTC</p>
    </div>}
  </section>;
}
