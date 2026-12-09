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
 * created. Start runs the timer at once and `open` creates the session meanwhile;
 * the screen stores its timer under the new id, then `show` switches to it.
 * Next keeps a left page mounted for Back: when it shows this screen again as a draft
 * (the session ended), `onFreshDraft` clears the old setup.
 */
export function useDraftSession(
  givenId: string | null,
  givenStartedAt: string | null,
  onFreshDraft: () => void,
) {
  const [created, setCreated] = useState<Opened | null>(null);
  const [lastGivenId, setLastGivenId] = useState(givenId);
  // Each fresh draft on this screen gets its own boxing calls.
  const [baseSeed] = useState(newDraftSeed);
  const [drafts, setDrafts] = useState(0);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  if (givenId !== lastGivenId) {
    setLastGivenId(givenId);
    // The server now renders the session (or, back to null, a new draft).
    setCreated(null);
    if (givenId === null) {
      setOpenError(null);
      setDrafts(drafts + 1);
      onFreshDraft();
    }
  }

  /** Runs the create call; the caller stores its timer, then calls `show`. */
  async function open(
    call: () => Promise<OpenDraftResult>,
  ): Promise<Opened | null> {
    setOpening(true);
    setOpenError(null);
    const result = await call();
    setOpening(false);
    if (!result.ok) {
      setOpenError(result.error);
      return null;
    }
    return result;
  }

  return {
    sessionId: givenId ?? created?.sessionId ?? null,
    startedAt: givenStartedAt ?? created?.startedAt ?? null,
    draftSeed: `${baseSeed}-${drafts}`,
    opening,
    openError,
    open,
    show: setCreated,
  };
}
