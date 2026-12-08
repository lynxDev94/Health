"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// One key for the one active session: a timer saved for another session is ignored
// and replaced, so stale entries never pile up. Only timestamps and timer settings
// are stored, nothing personal.
const KEY = "health:workout-timer:v1";

const listeners = new Set<() => void>();
// Mirrors storage, and keeps the timer working when storage is unavailable
// (private mode, quota): it then just doesn't survive a reload.
let memory: string | null | undefined;

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): string | null {
  if (memory === undefined) memory = readStorage();
  return memory;
}

function write(value: string | null): void {
  memory = value;
  try {
    if (value === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, value);
  } catch {
    // Storage full or blocked: the in-memory copy still works.
  }
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key !== KEY) return;
  memory = event.newValue;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => null;

/**
 * Timer state for one session that survives leaving the screen, a reload or the app
 * being closed. `parse` checks the stored shape (it comes from the browser, so it is
 * not trusted) and must be a stable function. The server render sees `null`.
 */
export function useStoredTimer<T>(
  sessionId: string,
  parse: (value: unknown) => T | null,
): [T | null, (next: T | null) => void] {
  const raw = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
  const value = useMemo(() => {
    if (raw === null) return null;
    try {
      const stored: unknown = JSON.parse(raw);
      if (!isRecord(stored) || stored.sessionId !== sessionId) return null;
      return parse(stored.state);
    } catch {
      return null;
    }
  }, [raw, sessionId, parse]);
  const set = useCallback(
    (next: T | null) =>
      write(next === null ? null : JSON.stringify({ sessionId, state: next })),
    [sessionId],
  );
  return [value, set];
}

/** Forgets any stored timer (on sign-out, so a shared browser keeps nothing). */
export function clearStoredTimer(): void {
  write(null);
}

const noSubscription = () => () => {};

/**
 * False in the server render and during hydration, true after. Lets a screen hold its
 * timer area until the stored state is known, instead of flashing the setup screen.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
