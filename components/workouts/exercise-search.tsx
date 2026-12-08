"use client";

import { type ActionOutcome, callAction } from "@/lib/workouts/call-action";
import { Search } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import {
  type ExerciseOption,
  searchExercises,
} from "@/app/(app)/train/actions";

import { ExerciseThumb } from "./exercise-thumb";
import { MediaCredits } from "./media-credits";

type ExerciseSearchProps = {
  /** adds the picked exercise (to a session or a routine) */
  add: (exerciseId: string) => Promise<ActionOutcome>;
  onAdded: () => void;
};

const DEBOUNCE_MS = 250;

export function ExerciseSearch({ add: addTo, onAdded }: ExerciseSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ExerciseOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [adding, startAdd] = useTransition();

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;
    const id = window.setTimeout(() => {
      startSearch(async () => {
        const found = await searchExercises(trimmed);
        if (!cancelled) setResults(found);
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [query]);

  function add(exerciseId: string) {
    setError(null);
    startAdd(async () => {
      const result = await callAction(() => addTo(exerciseId));
      if (result.ok) onAdded();
      else setError(result.error);
    });
  }

  const showResults = query.trim().length >= 2;
  return (
    <div className="flex flex-col gap-3">
      <label className="relative">
        <span className="sr-only">Search exercises</span>
        <Search
          size={18}
          aria-hidden="true"
          className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Bench press, squat, row…"
          className="h-12 w-full rounded-button border border-track bg-background pr-3 pl-10 text-base focus:border-primary focus:outline-none"
        />
      </label>
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-muted-foreground empty:hidden"
      >
        {error ??
          (showResults && searching
            ? "Searching…"
            : showResults && results.length === 0
              ? "No exercises found."
              : "")}
      </p>
      {showResults ? (
        <ul
          className="flex max-h-[52dvh] flex-col gap-2 overflow-y-auto"
          aria-label="Search results"
        >
          {results.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => add(option.id)}
                disabled={adding}
                className="flex w-full items-center gap-3 rounded-2xl border border-track p-2.5 text-left disabled:opacity-60"
              >
                <ExerciseThumb src={option.thumbSrc} className="size-12" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-base font-semibold capitalize">
                    {option.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {option.detail}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {showResults ? (
        <MediaCredits attributions={results.map((r) => r.attribution)} />
      ) : null}
    </div>
  );
}
