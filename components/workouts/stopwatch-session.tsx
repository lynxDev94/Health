"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { openDraftSession } from "@/app/(app)/train/actions";
import { Column, Columns } from "@/components/layout/columns";
import { callAction } from "@/lib/workouts/call-action";
import { formatClock } from "@/lib/workouts/format";
import {
  STORED_URL_MAX,
  type StopwatchState,
  parseStopwatchState,
} from "@/lib/workouts/timer-state";
import {
  useHydrated,
  useStoredTimer,
  writeStoredTimer,
} from "@/lib/workouts/use-stored-timer";
import { isYouTubeVideoUrl } from "@/lib/workouts/youtube";

import { FinishForm } from "./finish-form";
import { ManualLogForm } from "./manual-log-form";
import { SetupActions } from "./setup-actions";
import { type SessionDraft, useDraftSession } from "./use-draft-session";
import { useWakeLock } from "./use-wake-lock";
import { WorkoutsSkeleton } from "./workouts-skeleton";

type StopwatchSessionProps = {
  /** null while a draft: the session is created on Start */
  sessionId: string | null;
  title: string;
  startedAt: string | null;
  youtubeUrl: string | null;
  linkRequired: boolean;
  /** set on a draft: what Start creates */
  draft: SessionDraft | null;
};

type Watch = StopwatchState;

/** YouTube classes and mobility: a link plus a stopwatch, then RPE. */
export function StopwatchSession({
  sessionId: givenId,
  title,
  startedAt: givenStartedAt,
  youtubeUrl,
  linkRequired,
  draft,
}: StopwatchSessionProps) {
  // A draft keeps the link in memory only, until Start creates the session.
  const [draftWatch, setDraftWatch] = useState<Watch | null>(null);
  const { sessionId, startedAt, opening, openError, open, show } =
    useDraftSession(givenId, givenStartedAt, () => setDraftWatch(null));
  const [stored, setStored] = useStoredTimer(
    sessionId ?? "",
    parseStopwatchState,
  );
  // The stopwatch as it is now, for storing once the session exists.
  const latestDraft = useRef(draftWatch);
  useEffect(() => {
    latestDraft.current = draftWatch;
  }, [draftWatch]);
  const setWatch = sessionId ? setStored : setDraftWatch;
  const hydrated = useHydrated();
  const watch: Watch = (sessionId ? stored : draftWatch) ?? {
    startedAt: null,
    accumulatedMs: 0,
    url: youtubeUrl ?? "",
  };
  const url = watch.url;
  const setUrl = (next: string) => setWatch({ ...watch, url: next });
  const [now, setNow] = useState(() => Date.now());
  const [finishing, setFinishing] = useState(false);
  const [manual, setManual] = useState(false);
  const running = watch.startedAt !== null;
  useWakeLock(running);

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [running]);

  const elapsedMs =
    watch.accumulatedMs +
    (watch.startedAt !== null ? Math.max(0, now - watch.startedAt) : 0);
  const validUrl = isYouTubeVideoUrl(url);
  const [linkError, setLinkError] = useState<string | null>(null);

  /** The link to save ("" for none), or why it can't be saved. */
  function checkLink():
    { ok: true; url: string } | { ok: false; error: string } {
    const hasText = url.trim() !== "";
    if ((linkRequired || hasText) && !validUrl) {
      return {
        ok: false,
        error:
          linkRequired && !hasText
            ? "Add the YouTube link for this class."
            : "That isn't a YouTube video link (youtube.com/watch… or youtu.be/…).",
      };
    }
    return { ok: true, url: validUrl ? url.trim() : "" };
  }

  /**
   * Creates the draft's session while its stopwatch already runs, then stores the
   * stopwatch under it. If it can't be created, the stopwatch goes back to zero.
   */
  async function openDraft() {
    if (!draft) return;
    const link = validUrl ? url.trim() : "";
    const opened = await open(() =>
      callAction(() =>
        openDraftSession({ ...draft, timed: null, youtubeUrl: link }),
      ),
    );
    if (opened) {
      writeStoredTimer(opened.sessionId, latestDraft.current);
      show(opened);
    } else {
      setDraftWatch({ startedAt: null, accumulatedMs: 0, url });
    }
  }

  function toggle() {
    const at = tapTime();
    if (!sessionId && !opening && watch.startedAt === null) void openDraft();
    setNow(at);
    setWatch(
      watch.startedAt === null
        ? { ...watch, startedAt: at }
        : {
            ...watch,
            startedAt: null,
            accumulatedMs: watch.accumulatedMs + (at - watch.startedAt),
          },
    );
  }

  if (!hydrated) return <WorkoutsSkeleton label="Loading workout" />;

  return (
    <div className="flex flex-col gap-3.5">
      <header className="flex items-center justify-between">
        <Link
          href="/"
          aria-label={sessionId ? "Minimise workout" : "Back"}
          className="flex size-11 items-center justify-center rounded-full bg-muted"
        >
          <ChevronDown size={20} strokeWidth={2.2} aria-hidden="true" />
        </Link>
        <h1 className="font-display text-[30px] font-extrabold tracking-[0.04em] uppercase">
          {title}
        </h1>
        <span className="w-11" />
      </header>

      {/* lg up: link and clock on the left, controls or the finish form on the right. */}
      <Columns className="lg:gap-10">
        <Column className="lg:gap-3.5">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
            YouTube link{linkRequired ? "" : " (optional)"}
            <input
              type="url"
              inputMode="url"
              maxLength={STORED_URL_MAX}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setLinkError(null);
              }}
              aria-invalid={linkError !== null}
              aria-describedby="youtube-link-error"
              placeholder="https://youtu.be/…"
              className="h-12 rounded-button border border-track bg-background px-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
            />
          </label>
          <p
            id="youtube-link-error"
            role="status"
            aria-live="polite"
            className="text-sm text-destructive empty:hidden"
          >
            {linkError ?? ""}
          </p>
          {validUrl ? (
            <a
              href={url.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-track text-sm font-semibold"
            >
              <ExternalLink size={16} aria-hidden="true" />
              Open video
            </a>
          ) : null}

          {manual ? null : (
            <div className="flex flex-col items-center gap-1 py-4">
              <span className="text-xs font-bold tracking-[0.14em] text-primary-text">
                {running ? "RUNNING" : elapsedMs > 0 ? "PAUSED" : "READY"}
              </span>
              <span
                role="timer"
                className="font-display text-[80px] leading-[0.9] font-extrabold tabular-nums md:text-[104px] lg:text-[136px]"
              >
                {formatClock(elapsedMs / 1000)}
              </span>
            </div>
          )}
        </Column>
        <Column className="lg:gap-3.5">
          {finishing && sessionId && startedAt ? (
            <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
              <FinishForm
                sessionId={sessionId}
                startedAt={startedAt}
                extra={{
                  activeSeconds:
                    elapsedMs > 0 ? Math.round(elapsedMs / 1000) : undefined,
                  youtubeUrl: validUrl ? url.trim() : "",
                }}
              />
            </section>
          ) : manual ? (
            <ManualLogForm
              sessionId={sessionId}
              draft={draft ? { ...draft, timed: null } : undefined}
              youtubeLink={() => {
                const link = checkLink();
                // Also flag the field itself, which sits above the form.
                if (!link.ok) setLinkError(link.error);
                return link;
              }}
              onCancel={() => setManual(false)}
            />
          ) : (
            <>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={toggle}
                  className="h-14 flex-1 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
                >
                  {running ? "PAUSE" : elapsedMs > 0 ? "RESUME" : "START"}
                </button>
                {sessionId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const link = checkLink();
                      if (!link.ok) {
                        setLinkError(link.error);
                        return;
                      }
                      if (running) toggle();
                      setFinishing(true);
                    }}
                    className="h-14 flex-1 rounded-button bg-inverse text-[15px] font-bold text-inverse-foreground"
                  >
                    Finish
                  </button>
                ) : null}
              </div>
              <p
                role="status"
                aria-live="polite"
                className="text-sm text-destructive empty:hidden"
              >
                {openError ?? ""}
              </p>
              {!running && elapsedMs === 0 ? (
                <SetupActions
                  sessionId={sessionId}
                  onLogManually={() => setManual(true)}
                />
              ) : null}
            </>
          )}
        </Column>
      </Columns>
    </div>
  );
}

/**
 * The clock, read in a tap handler. (Called inline, the compiler takes the handler for
 * render code once it also creates the draft session.)
 */
function tapTime(): number {
  return Date.now();
}
