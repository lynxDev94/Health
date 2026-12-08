// No imports: used by client components.

/** 62.5 → "62.5", 60 → "60". */
export function formatKg(kg: number): string {
  return String(Math.round(kg * 100) / 100);
}

/** 1452 s → "24:12", 3725 s → "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, "0");
  if (hours > 0)
    return `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`;
  return `${minutes}:${seconds}`;
}

/** Round up so a 10-second countdown shows 0:10 until it really ends. */
export function formatCountdown(remainingMs: number): string {
  return formatClock(Math.ceil(remainingMs / 1000));
}
