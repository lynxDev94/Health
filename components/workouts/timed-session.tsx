"use client";

import { ChevronDown, Mic, Minus, Plus, Volume2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Column, Columns } from "@/components/layout/columns";
import {
  type Phase,
  buildSchedule,
  stateAt,
  totalMs,
} from "@/lib/rules/workouts/timer";
import { openDraftSession } from "@/app/(app)/train/actions";
import { cn } from "@/lib/utils";
import { type Sounds, createSounds } from "@/lib/workouts/audio";
import { callAction } from "@/lib/workouts/call-action";
import {
  callCueKey,
  callIndexAt,
  untilNextCallMs,
} from "@/lib/rules/boxing/cues";
import {
  type CallPace,
  type SessionPlan,
  callAt,
  sessionPlan,
  spokenCall,
} from "@/lib/rules/boxing/select";
import { themeById } from "@/lib/rules/boxing/themes";
import { useBoxingPrefs } from "@/lib/workouts/boxing-prefs";
import type { TimedDefaults } from "@/lib/workouts/constants";
import { formatClock, formatCountdown } from "@/lib/workouts/format";
import {
  type IntervalRun,
  type IntervalState,
  TIMED_LIMITS,
  parseIntervalState,
} from "@/lib/workouts/timer-state";
import {
  useHydrated,
  useStoredTimer,
  writeStoredTimer,
} from "@/lib/workouts/use-stored-timer";

import {
  BoxingSetup,
  CallCard,
  NextRoundCard,
  PaceButton,
} from "./boxing-calls";
import { FinishForm } from "./finish-form";
import { ManualLogForm } from "./manual-log-form";
import { SetupActions } from "./setup-actions";
import { type SessionDraft, useDraftSession } from "./use-draft-session";
import { useWakeLock } from "./use-wake-lock";
import { WorkoutsSkeleton } from "./workouts-skeleton";

type TimedSessionProps = {
  /** null while a draft: the session is created on Start */
  sessionId: string | null;
  title: string;
  startedAt: string | null;
  initial: TimedDefaults;
  /** boxing: combo calls during work rounds */
  combos: boolean;
  /** set on a draft: what Start creates */
  draft: SessionDraft | null;
};

type Run = IntervalRun;

const RING_RADIUS = 112;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
/** The bell rings about 1.5 s; the round's theme is spoken as it fades. */
const THEME_AFTER_BELL_MS = 1200;

export function TimedSession({
  sessionId: givenId,
  title,
  startedAt: givenStartedAt,
  initial,
  combos,
  draft,
}: TimedSessionProps) {
  // A draft keeps its setup in memory only, until Start creates the session.
  const [draftState, setDraftState] = useState<IntervalState | null>(null);
  const { sessionId, startedAt, draftSeed, openError, open, show } =
    useDraftSession(givenId, givenStartedAt, () => setDraftState(null));
  const [stored, setStored] = useStoredTimer(
    sessionId ?? "",
    parseIntervalState,
  );
  const hydrated = useHydrated();
  const current = sessionId ? stored : draftState;
  const write = sessionId ? setStored : setDraftState;
  const seed = current?.seed ?? sessionId ?? draftSeed;
  const config = current?.config ?? initial;
  const run: Run = current?.run ?? { status: "setup" };
  // A draft's seed travels with its timer into the session it creates.
  const storedSeed = sessionId ? current?.seed : draftSeed;
  // The timer as it is now, for storing once the session exists (Start doesn't wait).
  const latestDraft = useRef(draftState);
  useEffect(() => {
    latestDraft.current = draftState;
  }, [draftState]);
  const setRun = (next: Run) =>
    write({ config, run: next, ...(storedSeed ? { seed: storedSeed } : {}) });
  const setConfig = useCallback(
    (next: TimedDefaults) =>
      write({
        config: next,
        run: { status: "setup" },
        ...(storedSeed ? { seed: storedSeed } : {}),
      }),
    [write, storedSeed],
  );
  // Audio only starts from a tap: after a reload the running timer needs one.
  const [soundReady, setSoundReady] = useState(false);
  const [manual, setManual] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [bellOn, setBellOn] = useState(true);
  // Combo calls are the point of a boxing round, so the voice starts on there.
  const [voiceOn, setVoiceOn] = useState(combos);
  const [boxing, setBoxing] = useBoxingPrefs();
  const sounds = useRef<Sounds | null>(null);
  const playedCues = useRef(new Set<string>());

  const schedule = useMemo(() => buildSchedule(config), [config]);
  const { level, pace } = boxing;
  const plan = useMemo(
    () =>
      combos
        ? sessionPlan({
            level,
            pace,
            rounds: config.rounds,
            workSeconds: config.workSeconds,
            seed,
          })
        : null,
    [combos, level, pace, config.rounds, config.workSeconds, seed],
  );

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
    plan,
    pace,
    sounds,
    played: playedCues,
  });

  // Leaving the screen mid-call shouldn't leave the voice talking.
  useEffect(() => () => sounds.current?.stop(), []);

  function finishEarly() {
    sounds.current?.stop();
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
    for (const key of dueCueKeys(schedule, elapsedMs, pace)) {
      playedCues.current.add(key);
    }
    enableSound();
  }

  async function start() {
    const s = enableSound();
    if (bellOn) s.bell();
    const at = tapTime();
    setNow(at);
    const running: Run = {
      status: "running",
      startedAt: at,
      pausedMs: 0,
      pausedAt: null,
    };
    setRun(running);
    if (!sessionId && draft) await openDraft();
  }

  /**
   * Creates the draft's session while its timer already runs. Once it exists, the
   * timer is stored under it (with the draft's seed: the same calls), so a reload or
   * Resume picks it up. If it can't be created, the timer goes back to setup.
   */
  async function openDraft() {
    if (!draft) return;
    const opened = await open(() =>
      callAction(() => openDraftSession({ ...draft, timed: config })),
    );
    if (opened) {
      writeStoredTimer(opened.sessionId, latestDraft.current);
      show(opened);
    } else {
      sounds.current?.stop();
      setDraftState({ config, run: { status: "setup" }, seed: draftSeed });
    }
  }

  function togglePause() {
    if (run.status !== "running") return;
    const at = Date.now();
    if (run.pausedAt === null) sounds.current?.stop();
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
  const call =
    plan && phase?.kind === "work"
      ? callAt(plan, phase.round, callIndexAt(phase.startMs, elapsedMs, pace))
      : null;
  const untilNextMs =
    call && plan && phase
      ? untilNextCallMs({
          plan,
          round: phase.round,
          phaseStartMs: phase.startMs,
          elapsedMs,
          pace,
        })
      : null;
  const nextTheme =
    plan && phase?.kind === "rest" ? plan.themes[phase.round] : undefined;
  const roundsDone =
    status === "done"
      ? config.rounds
      : (phase?.round ?? 1) - (phase?.kind === "work" ? 1 : 0);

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
          draft={draft ? { ...draft, timed: config } : undefined}
          onCancel={() => setManual(false)}
        />
      ) : (
        // lg up: the clock on the left (sticky), the call, setup and controls on the right.
        <Columns className="lg:gap-10">
          <Column className="lg:sticky lg:top-8 lg:gap-5">
            <div className="relative size-55 self-center md:size-72 lg:size-96">
              <svg
                width="220"
                height="220"
                viewBox="0 0 250 250"
                aria-hidden="true"
                className="size-full"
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
                    "text-xs font-bold tracking-[0.14em] lg:text-sm",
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
                    "font-display text-[80px] leading-[0.9] font-extrabold tabular-nums md:text-[104px] lg:text-[136px]",
                    !state.done && state.warning && "text-primary-text",
                  )}
                >
                  {run.status === "setup"
                    ? formatClock(config.workSeconds)
                    : status === "done"
                      ? formatClock(elapsedMs / 1000)
                      : formatCountdown(state.done ? 0 : state.remainingMs)}
                </span>
                <span className="text-sm text-muted-foreground lg:text-base">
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
          </Column>
          <Column className="lg:gap-3.5">
            {status === "running" && call ? (
              <CallCard
                call={call}
                untilNextMs={untilNextMs}
                paceMs={pace * 1000}
              />
            ) : null}
            {status === "running" && nextTheme ? (
              <NextRoundCard name={themeById(nextTheme).name} />
            ) : null}

            {run.status === "setup" ? (
              <TimerSettings config={config} onChange={setConfig} />
            ) : null}
            {run.status === "setup" && plan ? (
              <BoxingSetup
                level={level}
                onLevel={(next) => setBoxing({ level: next, pace })}
                plan={plan}
              />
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
                      onClick={() => {
                        if (voiceOn) sounds.current?.stop();
                        setVoiceOn(!voiceOn);
                      }}
                      icon={<Mic size={16} aria-hidden="true" />}
                    >
                      Voice calls
                    </ToggleButton>
                    <PaceButton
                      pace={pace}
                      onChange={(next) => setBoxing({ level, pace: next })}
                    />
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
                  onClick={() => void start()}
                  className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
                >
                  START
                </button>
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm text-destructive empty:hidden"
                >
                  {openError ?? ""}
                </p>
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
                {sessionId && startedAt ? (
                  <FinishForm
                    sessionId={sessionId}
                    startedAt={startedAt}
                    extra={{
                      activeSeconds: Math.round(elapsedMs / 1000),
                      timed: config,
                    }}
                  />
                ) : null}
              </section>
            )}
          </Column>
        </Columns>
      )}
    </div>
  );
}

/**
 * The clock, read in a tap handler. (Called inline, the compiler takes Start for render
 * code once it also creates the draft session.)
 */
function tapTime(): number {
  return Date.now();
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
  /** boxing only: the round themes and combos to call */
  plan: SessionPlan | null;
  pace: CallPace;
  sounds: React.RefObject<Sounds | null>;
  /** cue keys already played (or skipped) */
  played: React.RefObject<Set<string>>;
};

/**
 * Plays each cue once: bell at phase changes, 10 s warning, and in boxing rounds the
 * theme at the bell then a combo every pace (spoken, or a chime with the voice off).
 */
function useCues({
  schedule,
  elapsedMs,
  active,
  finished,
  bellOn,
  voiceOn,
  plan,
  pace,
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
    if (plan && state.phase.kind === "work") {
      const { round } = state.phase;
      const n = callIndexAt(state.phase.startMs, elapsedMs, pace);
      const call = callAt(plan, round, n);
      if (call) {
        once(callCueKey(state.index, n, pace), () => {
          if (call.kind === "theme") {
            // Said after the bell has rung out, not over it.
            if (voiceOn) {
              s.speak(
                `Round ${round}. ${call.theme.spoken}`,
                bellOn ? THEME_AFTER_BELL_MS : 0,
              );
            }
          } else if (voiceOn) {
            s.speak(spokenCall(call.combo));
          } else {
            s.chime();
          }
        });
      }
    }
  }, [
    schedule,
    elapsedMs,
    active,
    finished,
    bellOn,
    voiceOn,
    plan,
    pace,
    sounds,
    played,
  ]);
}

/** Keys of the cues due at this moment (same keys as useCues plays). */
function dueCueKeys(
  schedule: Phase[],
  elapsedMs: number,
  pace: CallPace,
): string[] {
  const state = stateAt(schedule, elapsedMs);
  if (state.done) return ["end"];
  const keys = [`phase-${state.index}`];
  if (state.warning) keys.push(`warn-${state.index}`);
  if (state.phase.kind === "work") {
    const n = callIndexAt(state.phase.startMs, elapsedMs, pace);
    keys.push(callCueKey(state.index, n, pace));
  }
  return keys;
}
