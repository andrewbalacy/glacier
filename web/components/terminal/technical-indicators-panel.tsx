import { InfoTooltip } from "@/components/terminal/info-tooltip";
import { formatPrice } from "@/lib/format";

import type { IntelligenceTone as Tone } from "@/lib/market-intelligence";
import { ToneBadge } from "./tone-badge";

function IndicatorRow({
  label,
  value,
  tone,
  toneLabel,
  info,
}: {
  label: string;
  value: string;
  tone?: Tone;
  toneLabel?: string;
  info?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex items-center gap-1.5 text-sm text-foreground/85">
        {label}
        {info}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm tabular-nums">{value}</span>
        {tone && toneLabel ? (
          <ToneBadge label={toneLabel} tone={tone} />
        ) : null}
      </div>
    </div>
  );
}

export function TechnicalIndicatorsPanel({
  rsi,
  macdHist,
  ema12,
  ema26,
  atr,
  price,
}: {
  rsi: number | null;
  macdHist: number | null;
  ema12: number | null;
  ema26: number | null;
  atr: number | null;
  price: number;
}) {
  const rsiTone: Tone = rsi === null ? "neutral" : rsi >= 70 || rsi <= 30 ? "warn" : "neutral";
  const rsiLabel = rsi === null ? "No data" : rsi >= 70 ? "Overbought" : rsi <= 30 ? "Oversold" : "Neutral";

  const macdTone: Tone = macdHist === null ? "neutral" : macdHist === 0 ? "neutral" : macdHist > 0 ? "up" : "down";
  const macdLabel = macdHist === null ? "No data" : macdHist === 0 ? "Neutral" : macdHist > 0 ? "Bullish" : "Bearish";

  const ema12Tone: Tone = ema12 === null ? "neutral" : price >= ema12 ? "up" : "down";
  const ema26Tone: Tone = ema26 === null ? "neutral" : price >= ema26 ? "up" : "down";

  return (
    <div className="rounded-lg border border-border bg-panel">
      <div className="panel-header-accent flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="text-sm font-semibold">Technical Indicators</span>
        <InfoTooltip label="Technical indicators">Indicators use up to 720 daily candles, including the current UTC day. The chart range only changes the visible history.</InfoTooltip>
      </div>
      <div className="divide-y divide-border">
        <IndicatorRow
          label="RSI (14)"
          value={rsi !== null ? rsi.toFixed(1) : "—"}
          tone={rsiTone}
          toneLabel={rsiLabel}
          info={
            <InfoTooltip label="RSI">The relative strength index compares gains and losses over 14 periods on a 0 to 100 scale. Readings of 70 or higher are overbought, 30 or lower oversold.</InfoTooltip>
          }
        />
        <IndicatorRow
          label="MACD (12, 26, 9)"
          value={macdHist !== null ? macdHist.toFixed(2) : "—"}
          tone={macdTone}
          toneLabel={macdLabel}
          info={
            <InfoTooltip label="MACD">The histogram shows the gap between MACD (12-period EMA minus 26-period EMA) and its 9-period signal line. Positive values mean MACD is above its signal.</InfoTooltip>
          }
        />
        <IndicatorRow
          label="EMA (12)"
          info={<InfoTooltip label="EMA (12)">The 12-period exponential moving average gives recent closes more weight. The badge compares the current price with this average.</InfoTooltip>}
          value={ema12 !== null ? formatPrice(ema12) : "—"}
          tone={ema12Tone}
          toneLabel={ema12 !== null ? (price >= ema12 ? "Bullish" : "Bearish") : "No data"}
        />
        <IndicatorRow
          label="EMA (26)"
          info={<InfoTooltip label="EMA (26)">The 26-period exponential moving average gives recent closes more weight. The badge compares the current price with this average.</InfoTooltip>}
          value={ema26 !== null ? formatPrice(ema26) : "—"}
          tone={ema26Tone}
          toneLabel={ema26 !== null ? (price >= ema26 ? "Bullish" : "Bearish") : "No data"}
        />
        <IndicatorRow
          label="ATR (14)"
          value={atr !== null ? formatPrice(atr) : "—"}
          info={
            <InfoTooltip label="ATR">Average true range measures typical movement over 14 periods, including gaps. A larger value means more volatility in either direction.</InfoTooltip>
          }
        />
      </div>
    </div>
  );
}
