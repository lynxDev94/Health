"use client";

import { ChevronDown, Info, Pencil, Play, Plus } from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  addExercise,
  addSet,
  deleteSet,
  removeExercise,
  saveExerciseNote,
} from "@/app/(app)/train/actions";
import { SwapIcon } from "@/components/icons";
import { Column, Columns } from "@/components/layout/columns";
import { cn } from "@/lib/utils";
import { type Sounds, createSounds } from "@/lib/workouts/audio";
import { callAction } from "@/lib/workouts/call-action";
import {
  DEFAULT_REST_SECONDS,
  DEFAULT_TARGET_SETS,
  NOTE_MAX,
} from "@/lib/workouts/constants";
import { formatKg } from "@/lib/workouts/format";
import { parseRestState } from "@/lib/workouts/timer-state";
import { useStoredTimer } from "@/lib/workouts/use-stored-timer";
import type { ExerciseView } from "@/lib/workouts/view-model";

import { ElapsedClock } from "./elapsed-clock";
import { ExerciseList } from "./exercise-list";
import { ExerciseSearch } from "./exercise-search";
import { ExerciseThumb } from "./exercise-thumb";
import { FinishForm } from "./finish-form";
import { MediaCredits } from "./media-credits";
import { RestTimer } from "./rest-timer";
import { PendingSetRow, SetRow } from "./set-row";
import { Sheet } from "./sheet";
import { SwapPicker } from "./swap-picker";

export type GymExercise = ExerciseView & {
  thumbSrc: string | null;
  /** the GIF (or still) shown large from lg up */
  mediaSrc: string | null;
  attribution: string | null;
};

type GymSessionProps = {
  sessionId: string;
  title: string;
  startedAt: string;
  /** when the latest completed set was added, epoch ms (end-time hint for a forgotten session) */
  lastSetAt: number | null;
  exercises: GymExercise[];
};

type OpenSheet = "add" | "swap" | "finish" | null;

function firstUnfinished(exercises: GymExercise[]): number {
  const index = exercises.findIndex(
    (e) => e.doneSets < Math.max(e.sets.length, DEFAULT_TARGET_SETS),
  );
  return index === -1 ? Math.max(0, exercises.length - 1) : index;
}

export function GymSession({
  sessionId,
  title,
  startedAt,
  lastSetAt,
  exercises,
}: GymSessionProps) {
  const [current, setCurrent] = useState(() => firstUnfinished(exercises));
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [rest, setRest] = useStoredTimer(sessionId, parseRestState);
  const restEndsAt = rest?.endsAt ?? null;
  const setRestEndsAt = useCallback(
    (endsAt: number | null) => setRest(endsAt === null ? null : { endsAt }),
    [setRest],
  );
  const sounds = useRef<Sounds | null>(null);
  const [seenCount, setSeenCount] = useState(exercises.length);

  // A newly added exercise becomes the current one (adjusting state during render,
  // React's pattern for reacting to a prop change without an effect).
  if (exercises.length !== seenCount) {
    if (exercises.length > seenCount) setCurrent(exercises.length - 1);
    setSeenCount(exercises.length);
  }

  const index = Math.min(current, Math.max(0, exercises.length - 1));
  const exercise = exercises[index];

  const startRest = useCallback(() => {
    sounds.current ??= createSounds();
    sounds.current.unlock();
    setRestEndsAt(
      Date.now() + (exercise?.restSeconds ?? DEFAULT_REST_SECONDS) * 1000,
    );
  }, [setRestEndsAt, exercise?.restSeconds]);

  const finishRest = useCallback(() => {
    sounds.current?.restEnd();
    setRestEndsAt(null);
  }, [setRestEndsAt]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const isLast = index >= exercises.length - 1;

  return (
    <div className="flex flex-col gap-3.5">
      <header className="flex items-center justify-between gap-2">
        <Link
          href="/"
          aria-label="Minimise workout"
          className="flex size-11 items-center justify-center rounded-full bg-muted"
        >
          <ChevronDown size={20} strokeWidth={2.2} aria-hidden="true" />
        </Link>
        <div className="min-w-0 text-center">
          <h1 className="font-display text-2xl font-extrabold tracking-[0.04em] uppercase">
            {title}
          </h1>
          <p className="text-xs text-muted-foreground">
            <ElapsedClock startedAt={startedAt} />
            {exercises.length > 0
              ? ` · exercise ${index + 1} of ${exercises.length}`
              : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSheet("finish")}
          className="h-11 rounded-full border border-track px-4 text-sm font-semibold"
        >
          Finish
        </button>
      </header>

      {/* lg up: the exercise list on the left, the current exercise on the right. */}
      <Columns className="lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* lg only: a plain element, since Column is `contents` on phones. */}
        <div className="hidden lg:sticky lg:top-8 lg:flex lg:min-w-0 lg:flex-col">
          <ExerciseList
            exercises={exercises}
            index={index}
            onSelect={setCurrent}
          />
        </div>
        <Column className="lg:gap-3.5">
          {exercises.length > 1 ? (
            <nav aria-label="Exercises" className="flex gap-1 lg:hidden">
              {exercises.map((e, i) => (
                <button
                  key={e.sessionExerciseId}
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={`Exercise ${i + 1}: ${e.name}`}
                  aria-current={i === index ? "step" : undefined}
                  className="flex h-6 flex-1 items-center"
                >
                  <span
                    className={cn(
                      "h-1 w-full rounded-full",
                      i === index
                        ? "bg-primary"
                        : e.doneSets > 0 && i < index
                          ? "bg-foreground"
                          : "bg-track",
                    )}
                  />
                </button>
              ))}
            </nav>
          ) : null}

          {exercise ? (
            <CurrentExercise
              // A swap keeps the slot id but changes the exercise: start fresh.
              key={`${exercise.sessionExerciseId}-${exercise.exerciseId}`}
              exercise={exercise}
              onSwap={() => setSheet("swap")}
              onSetCompleted={startRest}
            />
          ) : (
            <section className="flex flex-col items-center gap-3 rounded-card bg-surface px-5 py-8 text-center">
              <p className="font-display text-3xl font-extrabold uppercase">
                Empty session
              </p>
              <p className="text-sm text-muted-foreground">
                Add your first exercise to start logging sets.
              </p>
            </section>
          )}

          {restEndsAt !== null ? (
            <RestTimer
              endsAt={restEndsAt}
              onChange={setRestEndsAt}
              onFinished={finishRest}
            />
          ) : null}

          <button
            type="button"
            onClick={() => setSheet("add")}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong text-[13px] font-semibold text-foreground-soft"
          >
            <Plus size={16} aria-hidden="true" />
            Add exercise
          </button>

          <UpNext exercises={exercises.slice(index + 1)} />

          {exercises.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                isLast ? setSheet("finish") : setCurrent(index + 1)
              }
              className="h-14 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground"
            >
              {isLast ? "FINISH WORKOUT" : "NEXT EXERCISE"}
            </button>
          ) : null}

          <MediaCredits attributions={exercises.map((e) => e.attribution)} />
        </Column>
      </Columns>

      <Sheet open={sheet === "add"} onClose={closeSheet} title="Add exercise">
        <ExerciseSearch
          add={(exerciseId) => addExercise(sessionId, exerciseId)}
          onAdded={closeSheet}
        />
      </Sheet>
      {exercise ? (
        <Sheet
          open={sheet === "swap"}
          onClose={closeSheet}
          title={`Swap ${exercise.name}`}
          subtitle={`Same pattern · ${exercise.subtitle}`}
        >
          <SwapPicker
            sessionExerciseId={exercise.sessionExerciseId}
            hasDoneSets={exercise.doneSets > 0}
            onSwapped={closeSheet}
          />
        </Sheet>
      ) : null}
      <Sheet
        open={sheet === "finish"}
        onClose={closeSheet}
        title="Finish workout"
      >
        <FinishForm
          sessionId={sessionId}
          startedAt={startedAt}
          lastSetMs={lastSetAt ?? undefined}
        />
      </Sheet>
    </div>
  );
}

type CurrentExerciseProps = {
  exercise: GymExercise;
  onSwap: () => void;
  onSetCompleted: () => void;
};

function CurrentExercise({
  exercise,
  onSwap,
  onSetCompleted,
}: CurrentExerciseProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(exercise.note ?? "");
  // Optimistic set list: a placeholder row appears on "Add set" and a removed row
  // disappears at once; the refreshed server data replaces both.
  const [adding, addPending] = useOptimistic(0, (n, by: number) => n + by);
  const [removed, markRemoved] = useOptimistic<string[], string>(
    [],
    (ids, id) => [...ids, id],
  );
  const sets = exercise.sets.filter((s) => !removed.includes(s.id));

  function add() {
    setError(null);
    startTransition(async () => {
      addPending(1);
      // The server copies the previous set's kg and reps; these are the fallback.
      const result = await callAction(() =>
        addSet(
          exercise.sessionExerciseId,
          exercise.suggested.weightKg,
          exercise.suggested.reps,
        ),
      );
      if (!result.ok) setError(result.error);
    });
  }

  function removeSet(setId: string) {
    setError(null);
    startTransition(async () => {
      markRemoved(setId);
      const result = await callAction(() => deleteSet(setId));
      if (!result.ok) setError(result.error);
    });
  }

  function saveNote() {
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        saveExerciseNote(exercise.sessionExerciseId, note),
      );
      if (result.ok) setEditingNote(false);
      else setError(result.error);
    });
  }

  function remove() {
    if (!window.confirm(`Remove ${exercise.name} from this workout?`)) return;
    startTransition(async () => {
      const result = await callAction(() =>
        removeExercise(exercise.sessionExerciseId),
      );
      if (!result.ok) setError(result.error);
    });
  }

  const lastSet = sets.at(-1);
  return (
    <>
      <section
        aria-labelledby="current-exercise"
        className="flex flex-col gap-2.5"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={`/exercises/${exercise.slug}`}
              aria-label={`How to do ${exercise.name}`}
              className="relative flex size-16 shrink-0 lg:size-44"
            >
              <ExerciseThumb
                src={exercise.thumbSrc}
                wideSrc={exercise.mediaSrc}
                className="size-16 rounded-[14px] lg:size-44 lg:rounded-[18px] lg:[&_img]:object-contain"
              />
              <span className="absolute right-1 bottom-1 flex size-5 items-center justify-center rounded-full bg-background/80 text-foreground lg:hidden">
                <Play size={10} fill="currentColor" aria-hidden="true" />
              </span>
            </Link>
            <div className="min-w-0">
              <h2
                id="current-exercise"
                className="font-display text-[34px] leading-[0.95] font-extrabold uppercase lg:text-[44px]"
              >
                {exercise.name}
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground capitalize">
                {exercise.subtitle}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Link
              href={`/exercises/${exercise.slug}`}
              aria-label="Exercise info"
              className="flex size-11 items-center justify-center rounded-xl border border-track"
            >
              <Info size={18} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onSwap}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-primary px-3 text-[13px] font-semibold text-primary-text"
            >
              <SwapIcon size={16} strokeWidth={2.2} />
              Swap
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-[13px]">
          <span className="rounded-[10px] bg-surface px-2.5 py-2 text-muted-foreground">
            Last time{" "}
            <b className="text-foreground">
              {exercise.lastTime ?? "no history yet"}
            </b>
          </span>
          {exercise.target ? (
            <span className="rounded-[10px] bg-primary/15 px-2.5 py-2 text-foreground-soft">
              Today{" "}
              <b className="text-primary-text">
                {exercise.target.weightKg > 0
                  ? `${formatKg(exercise.target.weightKg)} kg`
                  : "—"}{" "}
                × {exercise.target.reps}
              </b>
              {exercise.target.delta ? ` · ${exercise.target.delta}` : null}
              {exercise.target.alternative
                ? ` · ${exercise.target.alternative}`
                : null}
            </span>
          ) : null}
        </div>
      </section>

      <section
        aria-label="Sets"
        className="rounded-[18px] bg-surface px-3.5 py-2.5"
      >
        <div className="grid grid-cols-[28px_1fr_68px_56px_44px] gap-2 pt-1 pb-2 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground">
          <span>SET</span>
          <span>PREVIOUS</span>
          <span className="text-center">KG</span>
          <span className="text-center">REPS</span>
          <span />
        </div>
        {sets.map((set) => (
          <SetRow
            key={set.id}
            set={set}
            exerciseName={exercise.name}
            removable={adding === 0 && set.id === lastSet?.id}
            onCompleted={onSetCompleted}
            onRemove={removeSet}
          />
        ))}
        {Array.from({ length: adding }, (_, i) => (
          <PendingSetRow
            key={`pending-${i}`}
            setNumber={(lastSet?.setNumber ?? 0) + i + 1}
          />
        ))}
        {editingNote ? (
          <div className="mt-2 flex flex-col gap-2">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-foreground-soft">
              Note for this exercise
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={NOTE_MAX}
                rows={2}
                autoFocus
                className="rounded-xl border border-track bg-background p-3 text-base font-normal text-foreground focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={saveNote}
              disabled={pending}
              className="h-11 rounded-xl bg-inverse text-sm font-bold text-inverse-foreground"
            >
              Save note
            </button>
          </div>
        ) : exercise.note ? (
          <p className="mt-2 text-[13px] text-foreground-soft">
            {exercise.note}
          </p>
        ) : null}
        <div className="mt-1 grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={add}
            className="h-11 rounded-xl border border-track text-[13px] font-semibold text-foreground-soft"
          >
            + Add set
          </button>
          <button
            type="button"
            onClick={() => setEditingNote((v) => !v)}
            aria-expanded={editingNote}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-track text-[13px] font-semibold text-foreground-soft"
          >
            <Pencil size={16} aria-hidden="true" />
            {exercise.note ? "Edit note" : "Add note"}
          </button>
        </div>
        <p
          role="status"
          aria-live="polite"
          className="mt-1 text-xs text-destructive empty:hidden"
        >
          {error ?? ""}
        </p>
        {exercise.sets.length === 0 ? (
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className="mt-1 h-11 w-full text-xs text-muted-foreground"
          >
            Remove exercise
          </button>
        ) : null}
      </section>
    </>
  );
}

function UpNext({ exercises }: { exercises: GymExercise[] }) {
  if (exercises.length === 0) return null;
  // lg up the exercise list shows what's next.
  return (
    <section
      aria-labelledby="up-next"
      className="flex flex-col gap-1.5 lg:hidden"
    >
      <h2
        id="up-next"
        className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground"
      >
        UP NEXT
      </h2>
      <ul>
        {exercises.map((e) => (
          <li
            key={e.sessionExerciseId}
            className="flex justify-between gap-3 border-b border-border py-1.5 text-sm last:border-b-0"
          >
            <span className="truncate capitalize">{e.name}</span>
            <span className="shrink-0 text-muted-foreground">{e.plan}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
