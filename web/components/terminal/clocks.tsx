"use client";

import { useEffect, useState } from "react";

function formatTime(date: Date, timeZone?: string): string {
  return date.toLocaleTimeString("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function Clocks() {
  // Starts null so server-rendered markup matches the first client
  // render exactly — avoids a hydration mismatch from clock drift.
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 1000);
    const kickoff = setTimeout(tick, 0); // defer first tick off the effect's sync call stack
    return () => {
      clearInterval(id);
      clearTimeout(kickoff);
    };
  }, []);

  return (
    <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="hidden text-[10px] uppercase tracking-wider text-mist/85 sm:inline">
          Local
        </span>
        {now ? formatTime(now) : "--:--:--"}
      </span>
      <span className="text-border">/</span>
      <span className="flex items-center gap-1.5">
        <span className="hidden text-[10px] uppercase tracking-wider text-mist/85 sm:inline">
          UTC
        </span>
        {now ? formatTime(now, "UTC") : "--:--:--"}
      </span>
    </div>
  );
}
