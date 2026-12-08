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

/** 51_120_000 ms → "14 h 12 min", 2_700_000 ms → "45 min". */
export function formatHoursMinutes(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** Epoch ms → "2026-12-08T19:42" in the browser's time zone, for datetime-local. */
export function toLocalInputValue(ms: number): string {
  const offsetMs = new Date(ms).getTimezoneOffset() * 60_000;
  return new Date(ms - offsetMs).toISOString().slice(0, 16);
}

/** "2026-12-08T19:42" (browser time zone) → epoch ms, NaN if blank or invalid. */
export function fromLocalInputValue(value: string): number {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    ? new Date(value).getTime()
    : Number.NaN;
}
