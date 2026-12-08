"use client";

import { ChevronDown, Mic, Minus, Plus, Volume2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  type Phase,
  buildSchedule,
  stateAt,
  totalMs,
} from "@/lib/rules/workouts/timer";
import { cn } from "@/lib/utils";
import { type Sounds, createSounds } from "@/lib/workouts/audio";
import { COMBO_INTERVALS, comboAt } from "@/lib/workouts/combos";
import type { TimedDefaults } from "@/lib/workouts/constants";
import { formatClock, formatCountdown } from "@/lib/workouts/format";
import {
  type IntervalRun,
  TIMED_LIMITS,
  parseIntervalState,
} from "@/lib/workouts/timer-state";
import { useHydrated, useStoredTimer } from "@/lib/workouts/use-stored-timer";

import { FinishForm } from "./finish-form";
import { ManualLogForm } from "./manual-log-form";
import { SetupActions } from "./setup-actions";
import { useWakeLock } from "./use-wake-lock";
import { WorkoutsSkeleton } from "./workouts-skeleton";

type TimedSessionProps = {
  sessionId: string;
  title: string;
  startedAt: string;
  initial: TimedDefaults;
  /** boxing: combo calls during work rounds */
  combos: boolean;
};

type Run = IntervalRun;

const RING_RADIUS = 112;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export function TimedSession({
  sessionId,
  title,
  startedAt,
  initial,
  combos,
}: TimedSessionProps) {
  const [stored, setStored] = useStoredTimer(sessionId, parseIntervalState);
  const hydrated = useHydrated();
  const config = stored?.config ?? initial;
  const run: Run = stored?.run ?? { status: "setup" };
  const setRun = (next: Run) => setStored({ config, run: next });
  const setConfig = useCallback(
    (next: TimedDefaults) =>
      setStored({ config: next, run: { status: "setup" } }),
    [setStored],
  );
  // Audio only starts from a tap: after a reload the running timer needs one.
  const [soundReady, setSoundReady] = useState(false);
  const [manual, setManual] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [bellOn, setBellOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(false);
  const [comboEvery, setComboEvery] = useState<number>(30);
  const sounds = useRef<Sounds | null>(null);
  const playedCues = useRef(new Set<string>());

  const schedule = useMemo(() => buildSchedule(config), [config]);

  const rawElapsedMs =
    run.status === "running"
      ? Math.max(0, (run.pausedAt ?? now) - run.startedAt - run.pausedMs)
      : run.status === "done"
        ? run.activeMs
        : 0;
  const elapsedMs = Math.min(rawElapsedMs, totalMs(schedule));
  const state = stateAt(schedule, elapsedMs);
  // The last phase ending finishes the run: derived, so no state update is needed.
  const status = run.status === "running" && state.done ? "done" : run.status;
  const ticking = status === "running";
  useWakeLock(ticking);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ticking]);

  useCues({
    schedule,
    elapsedMs,
    active:
      status === "running" && run.status === "running" && run.pausedAt === null,
    finished: status === "done" && run.status === "running",
    bellOn,
    voiceOn,
    combos,
    comboEvery,
    sounds,
    played: playedCues,
  });

  function finishEarly() {
    sounds.current?.bell();
    setRun({ status: "done", activeMs: elapsedMs });
  }

  function enableSound(): Sounds {
    sounds.current ??= createSounds();
    sounds.current.unlock();
    setSoundReady(true);
    return sounds.current;
  }

  /** After a reload: sound back on, without replaying cues already due. */
  function resumeSound() {
    for (const key of dueCueKeys(schedule, elapsedMs, comboEvery)) {
      playedCues.current.add(key);
    }
    enableSound();
  }

  function start() {
    const s = enableSound();
    if (bellOn) s.bell();
    const at = Date.now();
    setNow(at);
    setRun({ status: "running", startedAt: at, pausedMs: 0, pausedAt: null });
  }

  function togglePause() {
    if (run.status !== "running") return;
    const at = Date.now();
    setRun(
      run.pausedAt === null
        ? { ...run, pausedAt: at }
        : {
            ...run,
            pausedMs: run.pausedMs + (at - run.pausedAt),
            pausedAt: null,
          },
    );
  }

  if (!hydrated) return <WorkoutsSkeleton label="Loading workout" />;

  const phase = state.done ? null : state.phase;
  const phaseLength = phase ? phase.endMs - phase.startMs : 1;
  const progress =
    phase && !state.done ? 1 - state.remainingMs / phaseLength : 1;
  const comboIndex =
    phase?.kind === "work"
      ? Math.floor((elapsedMs - phase.startMs) / (comboEvery * 1000))
      : -1;
  const roundsDone =
    status === "done"
      ? config.rounds
      : (phase?.round ?? 1) - (phase?.kind === "work" ? 1 : 0);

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
        <div className="text-center">
          <h1 className="font-display text-[30px] font-extrabold tracking-[0.04em] uppercase">
            {title}
          </h1>
          <p className="text-[13px] text-muted-foreground">
            {config.rounds} rounds × {formatClock(config.workSeconds)} ·{" "}
            {formatClock(config.restSeconds)} rest
          </p>
        </div>
        <span className="w-11" />
      </header>

      {manual ? (
        <ManualLogForm
          sessionId={sessionId}
          onCancel={() => setManual(false)}
        />
      ) : (
        <>
          <div className="relative size-55 self-center">
            <svg
              width="220"
              height="220"
              viewBox="0 0 250 250"
              aria-hidden="true"
            >
              <circle
                cx="125"
                cy="125"
                r={RING_RADIUS}
                fill="none"
                className="stroke-muted"
                strokeWidth="14"
              />
              <circle
                cx="125"
                cy="125"
                r={RING_RADIUS}
                fill="none"
                className={
                  phase?.kind === "rest"
                    ? "stroke-foreground-soft"
                    : "stroke-primary"
                }
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={`${RING_LENGTH * progress} ${RING_LENGTH}`}
                transform="rotate(-90 125 125)"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
              <span
                className={cn(
                  "text-xs font-bold tracking-[0.14em]",
                  phase?.kind === "rest"
                    ? "text-foreground-soft"
                    : "text-primary-text",
                )}
              >
                {run.status === "setup"
                  ? "READY"
                  : status === "done"
                    ? "DONE"
                    : phase?.kind === "rest"
                      ? "REST"
                      : "WORK"}
              </span>
              <span
                role="timer"
                className={cn(
                  "font-display text-[80px] leading-[0.9] font-extrabold tabular-nums",
                  !state.done && state.warning && "text-primary-text",
                )}
              >
                {run.status === "setup"
                  ? formatClock(config.workSeconds)
                  : status === "done"
                    ? formatClock(elapsedMs / 1000)
                    : formatCountdown(state.done ? 0 : state.remainingMs)}
              </span>
              <span className="text-sm text-muted-foreground">
                {status === "done"
                  ? "Total time"
                  : `Round ${phase?.round ?? 1} of ${config.rounds}`}
              </span>
            </div>
          </div>

          <div
            className="flex gap-1.5"
            aria-label={`${roundsDone} of ${config.rounds} rounds done`}
            role="img"
          >
            {Array.from({ length: config.rounds }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  i < roundsDone
                    ? "bg-foreground"
                    : i === roundsDone && status === "running"
                      ? "bg-primary"
                      : "bg-track",
                )}
              />
            ))}
          </div>

          {combos && status === "running" && phase?.kind === "work" ? (
            <ComboCard
              index={comboIndex}
              phase={phase}
              elapsedMs={elapsedMs}
              every={comboEvery}
            />
          ) : null}

          {run.status === "setup" ? (
            <TimerSettings config={config} onChange={setConfig} />
          ) : null}

          {status !== "done" ? (
            <div className="grid grid-cols-3 gap-1.5">
              <ToggleButton
                pressed={bellOn}
                onClick={() => setBellOn((v) => !v)}
                icon={<Volume2 size={16} aria-hidden="true" />}
              >
                Bell {bellOn ? "on" : "off"}
              </ToggleButton>
              {combos ? (
                <>
                  <ToggleButton
                    pressed={voiceOn}
                    onClick={() => setVoiceOn((v) => !v)}
                    icon={<Mic size={16} aria-hidden="true" />}
                  >
                    Voice calls
                  </ToggleButton>
                  <button
                    type="button"
                    onClick={() =>
                      setComboEvery(
                        COMBO_INTERVALS[
                          (COMBO_INTERVALS.indexOf(comboEvery as 15) + 1) %
                            COMBO_INTERVALS.length
                        ] ?? 30,
                      )
                    }
                    aria-label={`Combo every ${comboEvery} seconds. Change`}
                    className="h-11 rounded-xl border border-track text-xs font-semibold text-foreground-soft"
                  >
                    Every {comboEvery} s
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          {status === "running" && !soundReady && (bellOn || voiceOn) ? (
            <button
              type="button"
              onClick={resumeSound}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong text-[13px] font-semibold text-foreground-soft"
            >
              <Volume2 size={16} aria-hidden="true" />
              Tap to turn the sound back on
            </button>
          ) : null}

          {run.status === "setup" ? (
            <>
              <button
                type="button"
                onClick={start}
                className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground"
              >
                START
              </button>
              <SetupActions
                sessionId={sessionId}
                onLogManually={() => setManual(true)}
              />
            </>
          ) : status === "running" ? (
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="h-14 flex-1 rounded-button border border-track text-[15px] font-semibold"
              >
                {run.status === "running" && run.pausedAt !== null
                  ? "Resume"
                  : "Pause"}
              </button>
              <button
                type="button"
                onClick={finishEarly}
                className="h-14 flex-1 rounded-button bg-inverse text-[15px] font-bold text-inverse-foreground"
              >
                Finish early
              </button>
            </div>
          ) : (
            <section className="flex flex-col gap-2.5 border-t border-border pt-3.5">
              <FinishForm
                sessionId={sessionId}
                startedAt={startedAt}
                extra={{
                  activeSeconds: Math.round(elapsedMs / 1000),
                  timed: config,
                }}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ComboCard({
  index,
  phase,
  elapsedMs,
  every,
}: {
  index: number;
  phase: Phase;
  elapsedMs: number;
  every: number;
}) {
  const combo = comboAt(index + (phase.round - 1) * 7);
  const intoCombo = (elapsedMs - phase.startMs) % (every * 1000);
  const nextIn = every * 1000 - intoCombo;
  const showNext = phase.endMs - elapsedMs > nextIn;
  return (
    <div className="rounded-2xl bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
          NOW · {combo.call.toUpperCase()}
        </span>
        {showNext ? (
          <span className="text-xs font-bold text-primary-text">
            Next combo in {formatCountdown(nextIn)}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[15px] font-semibold">{combo.cue}</p>
      <div className="mt-2.5 h-1 rounded-full bg-track">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${(intoCombo / (every * 1000)) * 100}%` }}
        />
      </div>
    </div>
  );
}

function ToggleButton({
  pressed,
  onClick,
  icon,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cn(
        "flex h-11 items-center justify-center gap-1.5 rounded-xl border border-track text-xs font-semibold",
        pressed ? "bg-muted text-foreground" : "text-muted-foreground",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

const SETTINGS = [
  {
    key: "rounds",
    label: "Rounds",
    step: 1,
    format: String,
    ...TIMED_LIMITS.rounds,
  },
  {
    key: "workSeconds",
    label: "Work",
    step: 10,
    format: formatClock,
    ...TIMED_LIMITS.workSeconds,
  },
  {
    key: "restSeconds",
    label: "Rest",
    step: 10,
    format: formatClock,
    ...TIMED_LIMITS.restSeconds,
  },
] as const;

function TimerSettings({
  config,
  onChange,
}: {
  config: TimedDefaults;
  onChange: (c: TimedDefaults) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {SETTINGS.map((s) => {
        const value = config[s.key];
        const set = (next: number) =>
          onChange({
            ...config,
            [s.key]: Math.min(s.max, Math.max(s.min, next)),
          });
        return (
          <div
            key={s.key}
            className="flex flex-col items-center gap-1 rounded-xl bg-surface p-2"
          >
            <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {s.label}
            </span>
            <span className="font-display text-2xl font-extrabold tabular-nums">
              {s.format(value)}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => set(value - s.step)}
                aria-label={`Less ${s.label.toLowerCase()}`}
                className="flex size-11 items-center justify-center rounded-lg border border-track"
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => set(value + s.step)}
                aria-label={`More ${s.label.toLowerCase()}`}
                className="flex size-11 items-center justify-center rounded-lg border border-track"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

type CueInput = {
  schedule: Phase[];
  elapsedMs: number;
  active: boolean;
  /** ran to the end on its own: ring the final bell */
  finished: boolean;
  bellOn: boolean;
  voiceOn: boolean;
  combos: boolean;
  comboEvery: number;
  sounds: React.RefObject<Sounds | null>;
  /** cue keys already played (or skipped) */
  played: React.RefObject<Set<string>>;
};

/** Plays each cue once: bell at phase changes, 10 s warning, combo chime and call. */
function useCues({
  schedule,
  elapsedMs,
  active,
  finished,
  bellOn,
  voiceOn,
  combos,
  comboEvery,
  sounds,
  played,
}: CueInput) {
  useEffect(() => {
    if (finished && !played.current.has("end")) {
      played.current.add("end");
      sounds.current?.bell();
    }
    if (!active) return;
    const state = stateAt(schedule, elapsedMs);
    const s = sounds.current;
    if (state.done || !s) return;
    const once = (key: string, play: () => void) => {
      if (played.current.has(key)) return;
      played.current.add(key);
      play();
    };
    if (state.index > 0 && bellOn) once(`phase-${state.index}`, () => s.bell());
    if (state.warning && bellOn) once(`warn-${state.index}`, () => s.warning());
    if (combos && state.phase.kind === "work") {
      const n = Math.floor(
        (elapsedMs - state.phase.startMs) / (comboEvery * 1000),
      );
      once(`combo-${state.index}-${n}`, () => {
        if (n > 0) s.chime();
        if (voiceOn) s.speak(comboAt(n + (state.phase.round - 1) * 7).call);
      });
    }
  }, [
    schedule,
    elapsedMs,
    active,
    finished,
    bellOn,
    voiceOn,
    combos,
    comboEvery,
    sounds,
    played,
  ]);
}

/** Keys of the cues due at this moment (same keys as useCues plays). */
function dueCueKeys(
  schedule: Phase[],
  elapsedMs: number,
  comboEvery: number,
): string[] {
  const state = stateAt(schedule, elapsedMs);
  if (state.done) return ["end"];
  const keys = [`phase-${state.index}`];
  if (state.warning) keys.push(`warn-${state.index}`);
  if (state.phase.kind === "work") {
    const n = Math.floor(
      (elapsedMs - state.phase.startMs) / (comboEvery * 1000),
    );
    keys.push(`combo-${state.index}-${n}`);
  }
  return keys;
}
