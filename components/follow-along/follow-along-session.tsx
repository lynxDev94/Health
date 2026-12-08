"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { saveVideoLength } from "@/app/(app)/train/follow-along/actions";
import { WidePage } from "@/components/layout/wide-page";
import { FinishForm } from "@/components/workouts/finish-form";
import { ManualLogForm } from "@/components/workouts/manual-log-form";
import { SetupActions } from "@/components/workouts/setup-actions";
import { useWakeLock } from "@/components/workouts/use-wake-lock";
import { WorkoutsSkeleton } from "@/components/workouts/workouts-skeleton";
import {
  NOCOOKIE_HOST,
  PLAYER_STATE,
  type YouTubePlayer,
  embedUrl,
  loadYouTubeApi,
} from "@/lib/follow-along/youtube-api";
import {
  MIN_WATCHED_SECONDS,
  loggedSeconds,
  videoMinutes,
} from "@/lib/rules/follow-along/library";
import { formatClock } from "@/lib/workouts/format";
import { parseWatchState } from "@/lib/workouts/timer-state";
import { useHydrated, useStoredTimer } from "@/lib/workouts/use-stored-timer";

export type SessionVideo = {
  id: string;
  title: string;
  channel: string | null;
  /** null when the video is no longer in the library: the player reports it */
  seconds: number | null;
  own: boolean;
};

type Props = { sessionId: string; startedAt: string; video: SessionVideo };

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
  const [now, setNow] = useState(() => Date.now());
  const [duration, setDuration] = useState(video.seconds);
  const [apiFailed, setApiFailed] = useState(false);
  const [step, setStep] = useState<"watch" | "finish" | "manual">("watch");
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  // Start of the stretch now playing: a ref for the player's callbacks, state for
  // the screen. Both change together, only in handlers.
  const sinceRef = useRef<number | null>(null);
  const [since, setSince] = useState<number | null>(null);
  // The latest saved total, for the player's callbacks (they outlive renders).
  const watchedRef = useRef(watchedMs);
  useEffect(() => {
    watchedRef.current = watchedMs;
  }, [watchedMs]);
  useWakeLock(playing);

  const startStretch = useCallback((at: number | null) => {
    sinceRef.current = at;
    setSince(at);
  }, []);

  /** Adds the time played since the last save to the stored total. */
  const flush = useCallback(
    (stillPlaying: boolean) => {
      const start = sinceRef.current;
      if (start === null) return;
      const at = Date.now();
      startStretch(stillPlaying ? at : null);
      watchedRef.current += Math.max(0, at - start);
      setStored({ watchedMs: watchedRef.current });
    },
    [setStored, startStretch],
  );

  useEffect(() => {
    if (!hydrated || step !== "watch" || !host.current) return;
    let cancelled = false;
    const container = host.current;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        // The API replaces the element it gets with its iframe: give it one React
        // doesn't own.
        const element = document.createElement("div");
        container.append(element);
        player.current = new YT.Player(element, {
          host: NOCOOKIE_HOST,
          videoId: video.id,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0, fs: 1 },
          events: {
            onReady: ({ target }) => {
              const seconds = Math.round(target.getDuration());
              if (seconds <= 0) return;
              setDuration(seconds);
              if (video.own) void saveVideoLength(video.id, seconds);
            },
            onStateChange: ({ data }) => {
              if (data === PLAYER_STATE.PLAYING) {
                if (sinceRef.current === null) startStretch(Date.now());
                setPlaying(true);
              } else {
                flush(false);
                setPlaying(false);
              }
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setApiFailed(true);
      });
    return () => {
      cancelled = true;
      flush(false);
      player.current?.destroy();
      player.current = null;
      container.replaceChildren();
    };
  }, [hydrated, step, video.id, video.own, flush, startStretch]);

  useEffect(() => {
    if (!playing) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const save = window.setInterval(() => flush(true), SAVE_EVERY_MS);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(save);
    };
  }, [playing, flush]);

  if (!hydrated) return <WorkoutsSkeleton label="Loading workout" />;

  const liveMs =
    watchedMs + (playing && since !== null ? Math.max(0, now - since) : 0);
  const watchedSeconds = liveMs / 1000;
  const logged =
    duration === null
      ? Math.round(watchedSeconds)
      : loggedSeconds({ watchedSeconds, videoSeconds: duration });

  function done() {
    player.current?.pauseVideo();
    flush(false);
    setPlaying(false);
    setStep(watchedSeconds >= MIN_WATCHED_SECONDS ? "finish" : "manual");
  }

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
        {step === "watch" ? (
          <div className="-mx-5 aspect-video overflow-hidden bg-inverse md:mx-0 md:rounded-[18px]">
            {apiFailed ? (
              <iframe
                src={embedUrl(video.id)}
                title={video.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="size-full"
              />
            ) : (
              <div ref={host} className="size-full" />
            )}
          </div>
        ) : null}

        <div className="flex flex-col gap-3.5">
          <div>
            <h2 className="text-lg leading-snug font-bold">{video.title}</h2>
            <p className="text-sm text-muted-foreground">
              {[
                video.channel,
                duration === null ? null : `${videoMinutes(duration)} min`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {step === "watch" ? (
            <>
              <p
                role="timer"
                aria-label="Time played here"
                className="text-sm text-foreground-soft tabular-nums"
              >
                {apiFailed
                  ? "Time isn't counted with this player: you'll enter the minutes when done."
                  : `Played here: ${formatClock(watchedSeconds)}${duration === null ? "" : ` of ${formatClock(duration)}`}`}
              </p>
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
              <button
                type="button"
                onClick={() => setStep("watch")}
                className="h-11 text-sm font-semibold text-muted-foreground"
              >
                Back to the video
              </button>
            </section>
          ) : (
            <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
              <p className="text-sm text-foreground-soft">
                {apiFailed
                  ? "How long did you follow along?"
                  : "Less than a minute played here. How long did you follow along?"}
              </p>
              <ManualLogForm
                sessionId={sessionId}
                initialMinutes={
                  duration === null ? undefined : videoMinutes(duration)
                }
                onCancel={() => setStep("watch")}
              />
            </section>
          )}
        </div>
      </div>
    </WidePage>
  );
}
