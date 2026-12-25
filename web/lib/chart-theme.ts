export type ChartColors = {
  bullish: string;
  bearish: string;
};

export type IndicatorColors = {
  ema: string;
  bb: string;
  sr: string;
};

export type IndicatorToggles = {
  ema: boolean;
  bb: boolean;
  volume: boolean;
  zones: boolean;
  sr: boolean;
};

export type ChartPreferences = {
  colors: ChartColors;
  indicatorColors: IndicatorColors;
  showGrid: boolean;
  /** 0 (invisible) – 1 (fully opaque) applied to support/resistance price lines. */
  srOpacity: number;
  indicators: IndicatorToggles;
};

// Indicator defaults use three distinct shades of the Glacier blue
// ramp (steel/glacier/ice) rather than gray — "distinct blue shades
// for default technical indicator overlays" per the Phase D.1 brief —
// while candles themselves stay financial-semantic green/red, never
// brand color.
export const DEFAULT_PREFERENCES: ChartPreferences = {
  colors: { bullish: "#22C55E", bearish: "#EF4444" },
  indicatorColors: { ema: "#7CB5DB", bb: "#A5D8F3", sr: "#456A91" },
  showGrid: true,
  srOpacity: 0.6,
  indicators: { ema: true, bb: true, volume: true, zones: false, sr: true },
};

const STORAGE_KEY = "glacier:chart-preferences:v1";

export function loadPreferences(): ChartPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      colors: { ...DEFAULT_PREFERENCES.colors, ...parsed.colors },
      indicatorColors: { ...DEFAULT_PREFERENCES.indicatorColors, ...parsed.indicatorColors },
      indicators: { ...DEFAULT_PREFERENCES.indicators, ...parsed.indicators },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: ChartPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable (private browsing quota, etc.) — display-only
    // preferences, safe to silently no-op.
  }
}

/** Applies `opacity` to a #rrggbb color, producing an rgba() string. */
export function withOpacity(hex: string, opacity: number): string {
  const clamped = Math.max(0, Math.min(1, opacity));
  const normalized = hex.replace("#", "");
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}
