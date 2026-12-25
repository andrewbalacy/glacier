import "./system.css";
import Link from "next/link";
import { Activity, ArrowUpRight, Clock3, Database, Server, Timer } from "lucide-react";
import { getIngestionHealth, getMarkets } from "@/lib/api-client";
import { systemState } from "@/lib/system-state";
import { formatAgo, formatTimestampAgo } from "@/lib/format";
import { AssetIcon } from "@/components/terminal/asset-icon";
import { InfoTooltip } from "@/components/terminal/info-tooltip";
import { ToneBadge } from "@/components/terminal/tone-badge";
import { RefreshSnapshot } from "@/components/terminal/refresh-snapshot";

const explanations = {
  Healthy: "All active markets have recent candle updates, complete coverage checks and no recent fetch errors.",
  Degraded: "The latest checks show missing data, a coverage gap, a fetch error or an incomplete service response.",
  Stale: "Ingestion or a market’s candle coverage check is older than the configured threshold.",
  Unavailable: "The ingestion health request failed. Freshness, coverage and scheduler state are unknown.",
};
export default async function SystemPage() {
  const [health, assets] = await Promise.all([
    getIngestionHealth().catch(()=>null),
    getMarkets().catch(()=>null),
  ]);
  const status = systemState(health,assets?.map(a=>a.symbol) ?? null);
  const fresh = health?.freshness;
  const lock = health?.lock;
  const rows = health?.coverage ?? [];
  const recent = health?.recent_fetches ?? [];
  const max = Math.max(1,...recent.map(f=>f.latency_ms ?? 0));
  const total = rows.length && rows.every(r=>r.actual_candle_count !== null)
    ? rows.reduce((n,r)=>n+Number(r.actual_candle_count),0) : null;
  const gaps = rows.length ? rows.reduce((n,r)=>n+r.gap_count,0) : null;
  const checked = new Date().toISOString();
  return <div className="gl-view monitor">
    <div className="view-heading">
      <div>
        <div className="flex items-center gap-4">
          <h1>System</h1><span className="health-state" data-state={status} role="status">{status}</span>
        </div>
        <p>{explanations[status]}</p>
      </div>
      <div className="readout"><time dateTime={checked}>Checked {checked.slice(11,19)} UTC</time><RefreshSnapshot/></div>
    </div>
    <section className="sheet vitals" aria-label="Service snapshot">
      <div>
        <h2><Server/>API health</h2>
        <strong className={!health ? "text-negative" : health.status !== "ok" ? "text-volatility" : ""}>{health ? health.status === "ok" ? "Reachable" : health.status : "Unavailable"}</strong>
        <p>Ingestion health endpoint</p>
      </div>
      <div>
        <h2><Clock3/>Last success</h2>
        <strong className={fresh?.stale ? "text-volatility" : ""}>{fresh ? formatAgo(fresh.seconds_since_last_success) : "Unknown"}</strong>
        <p>{fresh ? `Stale after ${fresh.stale_threshold_seconds}s` : "Threshold unavailable"}</p>
      </div>
      <div>
        <h2><Timer/>Scheduler lock <InfoTooltip label="Scheduler lock">A database lock allows one writer at a time. An idle lock is normal between cycles and does not confirm scheduler uptime.</InfoTooltip></h2>
        <strong>{lock?.locked == null ? "Unknown" : lock.locked ? "Held" : "Idle"}</strong>
        <p>{lock?.heartbeat_at ? "Heartbeat "+formatTimestampAgo(lock.heartbeat_at) : "No heartbeat reported"}</p>
      </div>
      <div>
        <h2><Database/>Stored candles</h2>
        <strong>{total?.toLocaleString("en-US") ?? "Unknown"}</strong>
        <p className={gaps ? "text-volatility!" : ""}>{gaps === null ? "Coverage unknown" : gaps+" coverage "+(gaps===1?"gap":"gaps")}</p>
      </div>
    </section>
    <div className="split">
      <section className="sheet">
        <div className="sheet-title"><h2>Recent ingestion</h2><span className="readout"><Activity size={17}/> {health ? recent.length+" attempts" : "Unavailable"}</span></div>
        {recent.length ? <table className="fetch-log">
          <thead><tr><th>Time (UTC)</th><th>Pair</th><th>Status</th><th>Rows written</th><th>Duration</th></tr></thead>
          <tbody>{recent.map((f,i)=><tr key={i}>
            <td><time dateTime={f.fetched_at} title={f.fetched_at}>{new Date(f.fetched_at).toISOString().slice(11,19)}</time></td>
            <td>{f.pair ?? "N/A"}</td>
            <td><ToneBadge tone={f.status==="ok"?"up":"down"} label={f.status}/></td>
            <td>{f.rows_upserted}</td>
            <td><div className="fetch-time">{f.latency_ms === null ? "N/A" : <>
              <span><i style={{width:100*f.latency_ms/max+"%"}}/></span>{f.latency_ms} ms</>}</div></td>
          </tr>)}</tbody>
        </table> : <p className="p-5">No fetch records available.</p>}
      </section>
      <div className="monitor-side">
        <section className="sheet">
          <div className="sheet-title"><h2>Historical coverage</h2>
            <InfoTooltip label="Historical coverage">Symbols come from the database asset linked to each coverage record. Dates show the first and last stored candles in UTC. Gaps come from the latest coverage check.</InfoTooltip>
          </div>
          {rows.length ? rows.map((row,i)=><div className="coverage-line" key={i}>
            <div className="flex items-center justify-between gap-2">
              <strong className="flex items-center gap-2">{row.symbol && <AssetIcon symbol={row.symbol} size={20}/>}{row.symbol ?? `Asset #${row.asset_id}`} · {row.interval==="1440" ? "Daily" : row.interval}</strong>
              <ToneBadge label={row.gap_count+" "+(row.gap_count===1?"gap":"gaps")} tone={row.gap_count?"warn":"neutral"}/>
            </div>
            <div className="date-line mono">{row.earliest_ts?.slice(0,10) ?? "N/A"}<span/>{row.latest_ts?.slice(0,10) ?? "N/A"}</div>
            <div className="quiet flex justify-between flex-wrap gap-2"><span>{row.actual_candle_count ?? "Unknown"} candles</span>
              {row.last_checked_at && <span>{row.stale ? "Stale" : "Checked"} {formatTimestampAgo(row.last_checked_at)}</span>}</div>
          </div>) : <p className="p-5">Coverage unavailable.</p>}
        </section>
        <section className="sheet">
          <div className="sheet-title"><h2>Market feeds</h2><span className="quiet">Kraken</span></div>
          {assets?.length ? assets.map(a=><Link key={a.symbol} className="instrument" href={`/asset/${a.symbol}`}>
            <AssetIcon symbol={a.symbol} size={28}/>{a.symbol}
            <span className="quiet ml-auto">{a.is_demo ? "Demo data" : formatTimestampAgo(a.ingested_at)}</span><ArrowUpRight size={15}/>
          </Link>) : <p className="p-5">Market list unavailable.</p>}
        </section>
      </div>
    </div>
  </div>;
}
