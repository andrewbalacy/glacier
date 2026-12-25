import { expect, it } from "vitest";
import type { IngestionHealth } from "./api-client";
import { systemState } from "./system-state";

const markets = ["BTC-USD","ETH-USD","SOL-USD"];
const snapshot = {
  active_symbols: markets,
  status:"ok", freshness:{stale:false}, lock:{locked:false},
  recent_fetches:[{status:"ok"}],
  coverage:markets.map((symbol,asset_id)=>({symbol,asset_id,gap_count:0,actual_candle_count:5})),
} as IngestionHealth;

it("allows idle locks between cycles",()=>{
  expect(systemState(snapshot,markets)).toBe("Healthy");
});
it("distinguishes an unavailable health check from stale ingestion",()=>{
  expect(systemState(null,markets)).toBe("Unavailable");
  expect(systemState({...snapshot,freshness:{...snapshot.freshness,stale:true}},markets)).toBe("Stale");
});
it("flags failed fetches, incomplete markets and coverage gaps",()=>{
  expect(systemState({...snapshot,recent_fetches:[{...snapshot.recent_fetches[0],status:"error"}]},markets)).toBe("Degraded");
  expect(systemState(snapshot,null)).toBe("Degraded");
  expect(systemState({...snapshot,coverage:snapshot.coverage.map(row=>({...row,gap_count:1}))},markets)).toBe("Degraded");
});

it("matches active symbols independently of order, count or database ID",()=>{
  expect(systemState(snapshot,[...markets].reverse())).toBe("Healthy");
  expect(systemState(snapshot,markets.slice(0,2))).toBe("Degraded");
  expect(systemState(snapshot,[markets[0],markets[1],markets[1]])).toBe("Degraded");
  const reduced = {...snapshot,active_symbols:markets.slice(0,1),coverage:snapshot.coverage.slice(0,1)};
  expect(systemState(reduced,reduced.active_symbols)).toBe("Healthy");
  expect(systemState({...snapshot,coverage:snapshot.coverage.map(r=>({...r,stale:r.symbol==="SOL-USD"}))},markets)).toBe("Stale");
});
