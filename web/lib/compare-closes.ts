export type Close = { date: string; close: number };

// Each series starts at the same observed close. Never fill missing dates.
export function compareCloses(series: Close[][], days: number) {
  const maps = series.map(points => new Map(points.map(p => [p.date, p.close])));
  const dates = (series[0] ?? []).map(p => p.date).filter(date => maps.every(map => (map.get(date) ?? 0) > 0));
  const last = Date.parse(dates.at(-1) ?? "");
  return dates.filter(date => last - Date.parse(date) < days * 86400000).map((date, _, window) => ({
    date,
    values: maps.map(map => 100 * (map.get(date)! / map.get(window[0])! - 1)),
  }));
}
