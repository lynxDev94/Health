"use client";

import { createContext, useContext } from "react";

/**
 * The reorderable group a task row sits in (a project section, a Next group). The task
 * sheet uses it for Move up / Move down, the keyboard and screen reader alternative to
 * dragging.
 */
export type ReorderGroup = {
  label: string;
  /** where the task is now (0-based), or null once it left the group */
  position: (taskId: string) => { index: number; count: number } | null;
  /** saves the move; null when the task can't go that way (or left the group) */
  move: (
    taskId: string,
    delta: -1 | 1,
  ) => Promise<{ ok: true } | { ok: false; error: string }> | null;
};

export const ReorderGroupContext = createContext<ReorderGroup | null>(null);

export function useReorderGroup(): ReorderGroup | null {
  return useContext(ReorderGroupContext);
}
