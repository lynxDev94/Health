"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { saveVideoLength } from "@/app/(app)/train/follow-along/actions";
import { WidePage } from "@/components/layout/wide-page";
import { FinishForm } from "@/components/workouts/finish-form";
import { ManualLogForm } from "@/components/workouts/manual-log-form";
import { SetupActions } from "@/components/workouts/setup-actions";
import { useDiscardSession } from "@/components/workouts/use-discard-session";
import { useWakeLock } from "@/components/workouts/use-wake-lock";
import { WorkoutsSkeleton } from "@/components/workouts/workouts-skeleton";
import {
  type WatchClock,
  played,
  playedMs,
  saved,
  stopped,
} from "@/lib/follow-along/watch-clock";
import { PLAYING, embedUrl } from "@/lib/follow-along/youtube-embed";
import {
  MIN_WATCHED_SECONDS,
  loggedSeconds,
  videoMinutes,
} from "@/lib/rules/follow-along/library";
import { formatClock } from "@/lib/workouts/format";
import { parseWatchState } from "@/lib/workouts/timer-state";
import { useHydrated, useStoredTimer } from "@/lib/workouts/use-stored-timer";

import { usePlayerEmbed } from "./use-player-embed";

export type SessionVideo = {
  /** null for a session without a video: it can still be logged or discarded */
  id: string | null;
  title: string;
  channel: string | null;
  /** null when the video is no longer in the library: the player reports it */
  seconds: number | null;
  own: boolean;
};

type Props = { sessionId: string; startedAt: string; video: SessionVideo };
type Step = "watch" | "finish" | "manual";

/** While playing, the watched time is saved this often (a reload loses at most this). */
const SAVE_EVERY_MS = 5000;

/**
 * Plays a follow-along video inline and counts the time it actually plays. Done logs
 * that time (at most the video's length) with how hard it was; under a minute played
 * here (watched on the TV, say), it asks for the minutes instead.
 */
export function FollowAlongSession({ sessionId, startedAt, video }: Props) {
  const hydrated = useHydrated();
  const [stored, setStored] = useStoredTimer(sessionId, parseWatchState);
  const watchedMs = stored?.watchedMs ?? 0;
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(video.seconds);
  const [step, setStep] = useState<Step>(video.id ? "watch" : "manual");
  // The clock lives in a ref for the player's handlers; `since` mirrors it for the screen.
  const clock = useRef<WatchClock>({ watchedMs: 0, since: null });
  const [since, setSince] = useState<number | null>(null);
  const lengthSaved = useRef(false);
  useEffect(() => {
    clock.current = { ...clock.current, watchedMs };
  }, [watchedMs]);
  useWakeLock(playing);

  const change = useCallback(
    (next: (c: WatchClock, now: number) => WatchClock) => {
      const before = clock.current;
      const after = next(before, Date.now());
      clock.current = after;
      setSince(after.since);
      if (after.watchedMs !== before.watchedMs) {
        setStored({ watchedMs: after.watchedMs });
      }
    },
    [setStored],
  );

  const { frame, tracking, pause } = usePlayerEmbed(
    hydrated && video.id !== null,
    {
      onState: (state) => {
        const isPlaying = state === PLAYING;
        change(isPlaying ? played : stopped);
        setPlaying(isPlaying);
      },
      onDuration: (seconds) => {
        setDuration(seconds);
        // An own video's typed minutes are corrected once, only when they differ.
        if (
          video.own &&
          video.id &&
          !lengthSaved.current &&
          videoMinutes(seconds) !== videoMinutes(video.seconds ?? 0)
        ) {
          lengthSaved.current = true;
          saveVideoLength(video.id, seconds).catch(() => undefined);
        }
      },
    },
  );

  // Save the running total now and then, so a reload or a closed tab loses little.
  useEffect(() => {
    if (!playing) return;
    const save = window.setInterval(() => change(saved), SAVE_EVERY_MS);
    return () => window.clearInterval(save);
  }, [playing, change]);

  // A hidden page (locked phone, another app) isn't counted: stop, and carry on when it
  // shows again if the video still plays (phones pause it, and the player then says so).
  useEffect(() => {
    if (!playing) return;
    const onVisibility = () =>
      change(document.visibilityState === "hidden" ? stopped : played);
    const onPageHide = () => change(stopped);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [playing, change]);

  // Leaving the page while playing keeps what played.
  useEffect(() => () => change(stopped), [change]);

  if (!hydrated) return <WorkoutsSkeleton label="Loading workout" />;

  function done() {
    pause();
    change(stopped);
    setPlaying(false);
    setStep(
      clock.current.watchedMs / 1000 >= MIN_WATCHED_SECONDS
        ? "finish"
        : "manual",
    );
  }

  const watchedSeconds = watchedMs / 1000;
  const logged =
    duration === null
      ? Math.round(watchedSeconds)
      : loggedSeconds({ watchedSeconds, videoSeconds: duration });
  const minutes = duration === null ? undefined : videoMinutes(duration);

  return (
    <WidePage className="gap-4">
      <header className="flex items-center justify-between">
        <Link
          href="/"
          aria-label="Minimise workout"
          className="flex size-11 items-center justify-center rounded-full bg-muted"
        >
          <ChevronDown size={20} strokeWidth={2.2} aria-hidden="true" />
        </Link>
        <h1 className="font-display text-[30px] font-extrabold tracking-[0.04em] uppercase">
          Follow-along
        </h1>
        <span className="w-11" />
      </header>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-start md:gap-6">
        {video.id ? (
          // Kept mounted while finishing, so "Back to the video" resumes where it was.
          <div
            hidden={step !== "watch"}
            className="-mx-5 aspect-video overflow-hidden bg-inverse md:mx-0 md:rounded-[18px]"
          >
            <iframe
              ref={frame}
              src={embedUrl(video.id, window.location.origin)}
              title={video.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin"
              className="size-full"
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-3.5">
          <div>
            <h2 className="text-lg leading-snug font-bold">{video.title}</h2>
            <p className="text-sm text-muted-foreground">
              {[video.channel, minutes === undefined ? null : `${minutes} min`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {step === "watch" ? (
            <>
              {tracking === "off" ? (
                <p className="text-sm text-foreground-soft">
                  Time isn&apos;t counted with this player: you&apos;ll enter
                  the minutes when done.
                </p>
              ) : (
                <PlayedClock
                  clock={{ watchedMs, since: playing ? since : null }}
                  duration={duration}
                />
              )}
              <button
                type="button"
                onClick={done}
                className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground"
              >
                DONE
              </button>
              {watchedMs === 0 && !playing ? (
                <SetupActions
                  sessionId={sessionId}
                  onLogManually={() => setStep("manual")}
                />
              ) : null}
            </>
          ) : step === "finish" ? (
            <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
              <p className="text-sm text-foreground-soft">
                Logged as {Math.max(1, Math.round(logged / 60))} min, the time
                it played here.
              </p>
              <FinishForm
                sessionId={sessionId}
                startedAt={startedAt}
                extra={{ activeSeconds: logged }}
              />
              <BackToVideo onBack={() => setStep("watch")} />
            </section>
          ) : video.id ? (
            <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
              <p className="text-sm text-foreground-soft">
                {tracking === "on"
                  ? "Less than a minute played here. How long did you follow along?"
                  : "How long did you follow along?"}
              </p>
              <ManualLogForm
                sessionId={sessionId}
                initialMinutes={minutes}
                onCancel={() => setStep("watch")}
                cancelLabel="Back to the video"
              />
            </section>
          ) : (
            <NoVideoStep sessionId={sessionId} minutes={minutes} />
          )}
        </div>
      </div>
    </WidePage>
  );
}

function BackToVideo({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="h-11 text-sm font-semibold text-muted-foreground"
    >
      Back to the video
    </button>
  );
}

/** A session without a video (shouldn't happen): log the minutes or throw it away. */
function NoVideoStep({
  sessionId,
  minutes,
}: {
  sessionId: string;
  minutes: number | undefined;
}) {
  const [error, setError] = useState<string | null>(null);
  const { discard } = useDiscardSession(sessionId, setError);
  return (
    <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
      <p className="text-sm text-foreground-soft">
        How long did you follow along?
      </p>
      <ManualLogForm
        sessionId={sessionId}
        initialMinutes={minutes}
        onCancel={discard}
        cancelLabel="Discard workout"
      />
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
    </section>
  );
}

/** "Played here: 2:05 of 13:54", ticking each second while the video plays. */
function PlayedClock({
  clock,
  duration,
}: {
  clock: WatchClock;
  duration: number | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (clock.since === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [clock.since]);
  return (
    <p
      role="timer"
      aria-label="Time played here"
      className="text-sm text-foreground-soft tabular-nums"
    >
      Played here: {formatClock(playedMs(clock, now) / 1000)}
      {duration === null ? "" : ` of ${formatClock(duration)}`}
    </p>
  );
}
