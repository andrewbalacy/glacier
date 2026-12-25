export function Sparkline({
  values,
  width = 96,
  height = 28,
  className,
  colorClassName,
  fillColor,
  gradientId,
}: {
  values: number[];
  width?: number;
  height?: number;
  className?: string;
  colorClassName?: string;
  /** Hex/rgb color for an area fill beneath the line. Omit for a bare line. */
  fillColor?: string;
  /**
   * Required (and must be unique in the document) when `fillColor` is
   * set — SVG gradient `id`s resolve against the whole document, so two
   * sparklines both named e.g. "sparkline-gradient" would collide and
   * one asset's card could silently render with another asset's color.
   */
  gradientId?: string;
}) {
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const isUp = values[values.length - 1] >= values[0];

  const coords = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((v - min) / range) * height;
    return [x, y] as const;
  });
  const points = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPath = `M${coords[0][0].toFixed(1)},${height} L${points.replace(/ /g, " L")} L${coords[
    coords.length - 1
  ][0].toFixed(1)},${height} Z`;

  const lineColor = colorClassName ? undefined : isUp ? "#22C55E" : "#EF4444";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden
    >
      {fillColor && gradientId ? (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillColor} stopOpacity={0.35} />
            <stop offset="100%" stopColor={fillColor} stopOpacity={0} />
          </linearGradient>
        </defs>
      ) : null}
      {fillColor && gradientId ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}
      <polyline
        points={points}
        fill="none"
        strokeWidth={1.5}
        className={colorClassName}
        stroke={lineColor}
      />
    </svg>
  );
}
