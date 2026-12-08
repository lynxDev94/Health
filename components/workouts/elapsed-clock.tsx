"use client";

import { useEffect, useState } from "react";

import { formatClock } from "@/lib/workouts/format";

/** Time since `startedAt` (ISO), ticking every second. */
export function ElapsedClock({ startedAt }: { startedAt: string }) {
  const start = Date.parse(startedAt);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  return (
    <span className="tabular-nums">
      {now === null ? "0:00" : formatClock((now - start) / 1000)}
    </span>
  );
}
