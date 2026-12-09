"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// One slot per kind: the open workout's timer, and the follow-along video being
// watched (no session until it is logged). A value saved for another session or video
// is ignored and replaced, so stale entries never pile up. Only timestamps and timer
// settings are stored, nothing personal.
const WORKOUT_KEY = "health:workout-timer:v1";
const WATCH_KEY = "health:follow-along-watch:v1";

type Slot = {
  key: string;
  listeners: Set<() => void>;
  // Mirrors storage, and keeps the timer working when storage is unavailable
  // (private mode, quota): it then just doesn't survive a reload.
  memory: string | null | undefined;
  getSnapshot: () => string | null;
  subscribe: (listener: () => void) => () => void;
  write: (value: string | null) => void;
};

function createSlot(key: string): Slot {
  const slot: Slot = {
    key,
    listeners: new Set(),
    memory: undefined,
    getSnapshot: () => {
      if (slot.memory === undefined) slot.memory = readStorage(key);
      return slot.memory;
    },
    subscribe: (listener) => {
      if (slot.listeners.size === 0) {
        window.addEventListener("storage", onStorage);
      }
      slot.listeners.add(listener);
      return () => {
        slot.listeners.delete(listener);
        if (slot.listeners.size === 0) {
          window.removeEventListener("storage", onStorage);
        }
      };
    },
    write: (value) => {
      slot.memory = value;
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
      } catch {
        // Storage full or blocked: the in-memory copy still works.
      }
      notify();
    },
  };
  function notify() {
    for (const listener of slot.listeners) listener();
  }
  function onStorage(event: StorageEvent) {
    if (event.key !== key) return;
    slot.memory = event.newValue;
    notify();
  }
  return slot;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

const workoutSlot = createSlot(WORKOUT_KEY);
const watchSlot = createSlot(WATCH_KEY);

const serverSnapshot = () => null;

function useSlot<T>(
  slot: Slot,
  owner: string,
  parse: (value: unknown) => T | null,
): [T | null, (next: T | null) => void] {
  const raw = useSyncExternalStore(
    slot.subscribe,
    slot.getSnapshot,
    serverSnapshot,
  );
  const value = useMemo(() => {
    if (raw === null) return null;
    try {
      const stored: unknown = JSON.parse(raw);
      if (!isRecord(stored) || stored.sessionId !== owner) return null;
      return parse(stored.state);
    } catch {
      return null;
    }
  }, [raw, owner, parse]);
  const set = useCallback(
    (next: T | null) =>
      slot.write(
        next === null
          ? null
          : JSON.stringify({ sessionId: owner, state: next }),
      ),
    [slot, owner],
  );
  return [value, set];
}

/**
 * Timer state for one session that survives leaving the screen, a reload or the app
 * being closed. `parse` checks the stored shape (it comes from the browser, so it is
 * not trusted) and must be a stable function. The server render sees `null`.
 */
export function useStoredTimer<T>(
  sessionId: string,
  parse: (value: unknown) => T | null,
): [T | null, (next: T | null) => void] {
  return useSlot(workoutSlot, sessionId, parse);
}

/**
 * The time a follow-along video has played, kept per video until it is logged,
 * discarded or another video is watched. Separate from the workout timer, so trying
 * a video never touches an open workout.
 */
export function useStoredWatch<T>(
  videoId: string,
  parse: (value: unknown) => T | null,
): [T | null, (next: T | null) => void] {
  return useSlot(watchSlot, videoId, parse);
}

/**
 * Stores a timer for a session that was just created (a draft's Start), before the
 * screen reads it under the new session id.
 */
export function writeStoredTimer(sessionId: string, state: unknown): void {
  workoutSlot.write(JSON.stringify({ sessionId, state }));
}

/** Forgets any stored timer (on sign-out, so a shared browser keeps nothing). */
export function clearStoredTimer(): void {
  workoutSlot.write(null);
  watchSlot.write(null);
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
