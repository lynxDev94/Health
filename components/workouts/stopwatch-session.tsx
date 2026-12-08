"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Column, Columns } from "@/components/layout/columns";
import { formatClock } from "@/lib/workouts/format";
import {
  STORED_URL_MAX,
  type StopwatchState,
  parseStopwatchState,
} from "@/lib/workouts/timer-state";
import { useHydrated, useStoredTimer } from "@/lib/workouts/use-stored-timer";
import { isYouTubeVideoUrl } from "@/lib/workouts/youtube";

import { FinishForm } from "./finish-form";
import { ManualLogForm } from "./manual-log-form";
import { SetupActions } from "./setup-actions";
import { useWakeLock } from "./use-wake-lock";
import { WorkoutsSkeleton } from "./workouts-skeleton";

type StopwatchSessionProps = {
  sessionId: string;
  title: string;
  startedAt: string;
  youtubeUrl: string | null;
  linkRequired: boolean;
};

type Watch = StopwatchState;

/** YouTube classes and mobility: a link plus a stopwatch, then RPE. */
export function StopwatchSession({
  sessionId,
  title,
  startedAt,
  youtubeUrl,
  linkRequired,
}: StopwatchSessionProps) {
  const [stored, setWatch] = useStoredTimer(sessionId, parseStopwatchState);
  const hydrated = useHydrated();
  const watch: Watch = stored ?? {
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

  function toggle() {
    const at = Date.now();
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
          aria-label="Minimise workout"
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
          {finishing ? (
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
                  className="h-14 flex-1 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground"
                >
                  {running ? "PAUSE" : elapsedMs > 0 ? "RESUME" : "START"}
                </button>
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
              </div>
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
