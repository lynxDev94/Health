"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { saveVideoLength } from "@/app/(app)/train/follow-along/actions";
import { BackLink } from "@/components/calendar/back-link";
import { WidePage } from "@/components/layout/wide-page";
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
import { useHydrated, useStoredWatch } from "@/lib/workouts/use-stored-timer";

import { FollowAlongLogForm } from "./follow-along-log-form";
import { usePlayerEmbed } from "./use-player-embed";

export type PlayerVideo = {
  id: string;
  title: string;
  channel: string | null;
  seconds: number;
  own: boolean;
};

/** Done: the seconds to log (null: the minutes are typed in). */
type Step = { name: "watch" } | { name: "log"; playedSeconds: number | null };

/** Stable for the storage hook; an expired value reads as nothing played. */
const parseStoredWatch = (value: unknown) => parseWatchState(value);

/** While playing, the watched time is saved this often (a reload loses at most this). */
const SAVE_EVERY_MS = 5000;

/**
 * Plays a follow-along video inline and counts the time it actually plays. Nothing is
 * logged until Done, so a video can be tried and left freely; the played time is kept
 * on the device until then. Done logs that time (at most the video's length) with how
 * hard it was; under a minute played here (watched on the TV), it asks for the minutes.
 */
export function FollowAlongPlayer({
  video,
  openWorkoutId,
}: {
  video: PlayerVideo;
  /** a workout still open: it must be finished or discarded before this is logged */
  openWorkoutId: string | null;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [stored, setStored] = useStoredWatch(video.id, parseStoredWatch);
  const watchedMs = stored?.watchedMs ?? 0;
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(video.seconds);
  const [step, setStep] = useState<Step>({ name: "watch" });
  // The clock lives in a ref for the player's handlers; `since` mirrors it for the screen.
  const clock = useRef<WatchClock>({ watchedMs: 0, since: null });
  const [since, setSince] = useState<number | null>(null);
  const lengthSaved = useRef(false);
  // The played time while a save is on its way (it is put back if the save fails).
  const savingMs = useRef(0);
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
        setStored({ watchedMs: after.watchedMs, savedAt: Date.now() });
      }
    },
    [setStored],
  );

  const { frame, tracking, pause } = usePlayerEmbed(hydrated, {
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
        !lengthSaved.current &&
        videoMinutes(seconds) !== videoMinutes(video.seconds)
      ) {
        lengthSaved.current = true;
        saveVideoLength(video.id, seconds).catch(() => undefined);
      }
    },
  });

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

  if (!hydrated) return <WorkoutsSkeleton label="Loading video" />;

  function stopPlaying() {
    pause();
    change(stopped);
    setPlaying(false);
  }

  function done() {
    stopPlaying();
    const seconds = loggedSeconds({
      watchedSeconds: clock.current.watchedMs / 1000,
      videoSeconds: duration,
    });
    setStep({
      name: "log",
      playedSeconds: seconds >= MIN_WATCHED_SECONDS ? seconds : null,
    });
  }

  /** Switch video and Discard: nothing is logged and the played time is dropped. */
  function leave(to: string) {
    stopPlaying();
    clock.current = { watchedMs: 0, since: null };
    setStored(null);
    router.push(to);
  }

  return (
    <WidePage className="gap-4">
      <header className="flex items-center gap-2">
        <BackLink href="/train/follow-along" label="Back to videos" />
        <h1 className="font-display text-[30px] leading-none font-extrabold tracking-[0.04em] uppercase">
          Follow-along
        </h1>
      </header>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-start md:gap-6">
        {/* Kept mounted while logging, so "Back to the video" resumes where it was. */}
        <div
          hidden={step.name !== "watch"}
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

        <div className="flex flex-col gap-3.5">
          <div>
            <h2 className="text-lg leading-snug font-bold">{video.title}</h2>
            <p className="text-sm text-muted-foreground">
              {[video.channel, `${videoMinutes(duration)} min`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {step.name === "watch" ? (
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
              {openWorkoutId ? (
                <p className="text-sm text-foreground-soft">
                  You have a workout open. Finish or discard it before logging
                  this video:{" "}
                  <Link
                    href={`/train/${openWorkoutId}`}
                    className="font-semibold text-primary underline"
                  >
                    open workout
                  </Link>
                  .
                </p>
              ) : null}
              <button
                type="button"
                onClick={done}
                className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground"
              >
                DONE
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => leave("/train/follow-along")}
                  className="h-11 rounded-xl border border-track text-sm font-semibold"
                >
                  Switch video
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      playedMs(clock.current, Date.now()) === 0 ||
                      window.confirm(
                        "Discard this video? The time it played isn't kept.",
                      )
                    ) {
                      leave("/train");
                    }
                  }}
                  className="h-11 rounded-xl border border-track text-sm font-semibold text-muted-foreground"
                >
                  Discard
                </button>
              </div>
            </>
          ) : (
            <>
              {step.playedSeconds === null ? (
                <p className="text-sm text-foreground-soft">
                  {tracking === "on"
                    ? "Less than a minute played here. How long did you follow along?"
                    : "How long did you follow along?"}
                </p>
              ) : null}
              <FollowAlongLogForm
                videoId={video.id}
                playedSeconds={step.playedSeconds}
                initialMinutes={videoMinutes(duration)}
                onSaving={(saving) => {
                  if (saving) {
                    savingMs.current = clock.current.watchedMs;
                    setStored(null);
                  } else {
                    setStored({
                      watchedMs: savingMs.current,
                      savedAt: Date.now(),
                    });
                  }
                }}
                onBack={() => setStep({ name: "watch" })}
              />
            </>
          )}
        </div>
      </div>
    </WidePage>
  );
}

/** "Played here: 2:05 of 13:54", ticking each second while the video plays. */
function PlayedClock({
  clock,
  duration,
}: {
  clock: WatchClock;
  duration: number;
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
      Played here: {formatClock(playedMs(clock, now) / 1000)} of{" "}
      {formatClock(duration)}
    </p>
  );
}
