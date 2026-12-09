"use client";

import { useState } from "react";

import type { OpenDraftResult } from "@/app/(app)/train/actions";
import type { DraftType } from "@/lib/workouts/schema";

/** A session screen opened as a draft: what Start (or Log without timer) creates. */
export type SessionDraft = {
  type: DraftType;
  /** today's plan row it was opened from, linked once the session exists */
  plannedSessionId: string | null;
};

type Opened = Extract<OpenDraftResult, { ok: true }>;

/** Seeds a draft's boxing calls until its session exists (not a secret). */
export function newDraftSeed(): string {
  return `d${Math.random().toString(36).slice(2, 14)}`;
}

/**
 * The session behind a screen: the one it was opened with, or the one a draft's Start
 * created. `open` runs the create call; `beforeShow` stores the running timer under the
 * new id before the screen switches to it.
 */
export function useDraftSession(
  givenId: string | null,
  givenStartedAt: string | null,
) {
  const [created, setCreated] = useState<Opened | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  async function open(
    call: () => Promise<OpenDraftResult>,
    beforeShow: (opened: Opened) => void,
  ): Promise<Opened | null> {
    setOpening(true);
    setOpenError(null);
    const result = await call();
    setOpening(false);
    if (!result.ok) {
      setOpenError(result.error);
      return null;
    }
    beforeShow(result);
    setCreated(result);
    return result;
  }

  return {
    sessionId: givenId ?? created?.sessionId ?? null,
    startedAt: givenStartedAt ?? created?.startedAt ?? null,
    opening,
    openError,
    open,
  };
}
