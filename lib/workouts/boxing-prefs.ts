"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import {
  CALL_PACES,
  type CallPace,
  DEFAULT_PACE,
} from "@/lib/rules/boxing/select";
import { LEVELS, type Level } from "@/lib/rules/boxing/types";

// Boxing level and call pace, remembered on this device (no profile column yet).
const KEY = "health:boxing-prefs:v1";

export type BoxingPrefs = { level: Level; pace: CallPace };

export const DEFAULT_BOXING_PREFS: Readonly<BoxingPrefs> = Object.freeze({
  level: "beginner",
  pace: DEFAULT_PACE,
});

/** Anything stored that isn't a known level or pace falls back to the default. */
export function parseBoxingPrefs(raw: string | null): BoxingPrefs {
  if (!raw) return DEFAULT_BOXING_PREFS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null)
      return DEFAULT_BOXING_PREFS;
    const { level, pace } = value as Record<string, unknown>;
    return {
      level: LEVELS.find((l) => l === level) ?? DEFAULT_BOXING_PREFS.level,
      pace: CALL_PACES.find((p) => p === pace) ?? DEFAULT_BOXING_PREFS.pace,
    };
  } catch {
    return DEFAULT_BOXING_PREFS;
  }
}

const listeners = new Set<() => void>();
let memory: string | null | undefined;

function getSnapshot(): string | null {
  if (memory === undefined) {
    try {
      memory = window.localStorage.getItem(KEY);
    } catch {
      memory = null;
    }
  }
  return memory;
}

/** Another tab (or the Home Screen app) changing the prefs. */
function onStorage(event: StorageEvent) {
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

export function useBoxingPrefs(): [BoxingPrefs, (next: BoxingPrefs) => void] {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const set = useCallback((next: BoxingPrefs) => {
    memory = JSON.stringify(next);
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      // Storage blocked: the choice lasts until the page closes.
    }
    for (const listener of listeners) listener();
  }, []);
  const prefs = useMemo(() => parseBoxingPrefs(raw), [raw]);
  return [prefs, set];
}
