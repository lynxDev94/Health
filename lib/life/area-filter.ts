"use client";

import { useSyncExternalStore } from "react";

/** The Projects area filter: an area id, "none" (No area) or null (all). Per device. */
export type AreaFilter = string | null;

export const NO_AREA = "none";
const KEY = "life.projects.area";
const listeners = new Set<() => void>();
// What was set in this tab even when storage refuses it.
let memory: AreaFilter | undefined;

function read(): AreaFilter {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    // Private mode or storage turned off: no filter.
    return null;
  }
}

/** Remembers the filter on this device (or forgets it with null). */
export function setAreaFilter(filter: AreaFilter): void {
  try {
    if (filter === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, filter);
  } catch {
    // Not remembered; the screen still filters until the next load.
  }
  memory = filter;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) {
      memory = undefined;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The stored filter; null on the server and before hydration. */
export function useAreaFilter(): AreaFilter {
  return useSyncExternalStore(
    subscribe,
    () => (memory !== undefined ? memory : read()),
    () => null,
  );
}
