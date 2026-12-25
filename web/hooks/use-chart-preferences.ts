"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
  type ChartPreferences,
} from "@/lib/chart-theme";

export function useChartPreferences() {
  // Starts at defaults so server-rendered markup matches the first
  // client render exactly, then syncs from localStorage after mount.
  const [prefs, setPrefs] = useState<ChartPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    // Deliberate one-time sync from localStorage after mount, not a
    // cascading-render pattern: the lazy-initializer alternative would
    // read localStorage during the client's first render too, before
    // hydration reconciliation, reintroducing the exact mismatch this
    // effect exists to avoid.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs(loadPreferences());
  }, []);

  const update = useCallback((patch: Partial<ChartPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  const updateColor = useCallback((key: keyof ChartPreferences["colors"], value: string) => {
    setPrefs((prev) => {
      const next = { ...prev, colors: { ...prev.colors, [key]: value } };
      savePreferences(next);
      return next;
    });
  }, []);

  const updateIndicatorColor = useCallback(
    (key: keyof ChartPreferences["indicatorColors"], value: string) => {
      setPrefs((prev) => {
        const next = { ...prev, indicatorColors: { ...prev.indicatorColors, [key]: value } };
        savePreferences(next);
        return next;
      });
    },
    [],
  );

  const updateIndicator = useCallback((key: keyof ChartPreferences["indicators"], value: boolean) => {
    setPrefs((prev) => {
      const next = { ...prev, indicators: { ...prev.indicators, [key]: value } };
      savePreferences(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    savePreferences(DEFAULT_PREFERENCES);
    setPrefs(DEFAULT_PREFERENCES);
  }, []);

  return { prefs, update, updateColor, updateIndicatorColor, updateIndicator, reset };
}
