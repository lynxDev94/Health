"use client";

import { ChevronDown } from "lucide-react";
import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { listMoreTop3Candidates, setTop3 } from "@/app/(app)/life/actions";
import { StarIcon } from "@/components/icons";
import { Sheet } from "@/components/workouts/sheet";
import { TOP3_ASKED_COOKIE, type Top3Candidate } from "@/lib/life/top3";
import { cn } from "@/lib/utils";

// One sheet per Focus screen, opened by the star, "Pick top 3" or "Pick more".
let open = false;
const listeners = new Set<() => void>();

function setOpen(next: boolean) {
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A button that opens "Pick today's 3". */
export function PickTop3Button({
  label,
  variant,
}: {
  label: string;
  /** "star": the round star in the Top 3 heading; "text": a small text button */
  variant: "star" | "text";
}) {
  return variant === "star" ? (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-text"
    >
      <StarIcon size={20} />
    </button>
  ) : (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex h-11 shrink-0 items-center rounded-full px-3 text-[13px] font-bold text-primary-text"
    >
      {label}
    </button>
  );
}

/**
 * "Pick today's 3" (16b): tap tasks in order (1, 2, 3), then Set. It opens by itself
 * on the first Focus visit of the day when no top 3 is set (`autoOpen`); a cookie keeps
 * that to once a day on this device.
 */
export function PickTop3Sheet({
  suggested,
  hasMore,
  current,
  autoOpen,
  today,
}: {
  suggested: Top3Candidate[];
  /** whether "Pick from all of Next" has anything to load */
  hasMore: boolean;
  /** today's picks still open, in rank order */
  current: string[];
  autoOpen: boolean;
  today: string;
}) {
  const isOpen = useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );

  useEffect(() => {
    // Checked here too: Back can show a cached render whose autoOpen is stale.
    if (!autoOpen || document.cookie.includes(`${TOP3_ASKED_COOKIE}=${today}`))
      return;
    document.cookie = `${TOP3_ASKED_COOKIE}=${today}; path=/life; max-age=172800; samesite=lax`;
    setOpen(true);
  }, [autoOpen, today]);

  // The sheet belongs to this screen: leaving Focus closes it.
  useEffect(() => () => setOpen(false), []);

  return (
    <Sheet open={isOpen} onClose={() => setOpen(false)} title="Pick today's 3">
      <PickForm suggested={suggested} hasMore={hasMore} current={current} />
    </Sheet>
  );
}

function PickForm({
  suggested,
  hasMore,
  current,
}: {
  suggested: Top3Candidate[];
  hasMore: boolean;
  current: string[];
}) {
  const [picked, setPicked] = useState<string[]>(current);
  // All of Next loads on request: most days the suggestions are enough.
  const [more, setMore] = useState<Top3Candidate[] | null>(null);
  const [loadingMore, startLoadingMore] = useTransition();

  function loadMore() {
    if (loadingMore) return;
    setError(null);
    startLoadingMore(async () => {
      const result = await listMoreTop3Candidates();
      if (result.ok) setMore(result.candidates);
      else setError(result.error);
    });
  }
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const hintId = useId();

  function toggle(id: string) {
    setError(null);
    setPicked((list) =>
      list.includes(id)
        ? list.filter((picked) => picked !== id)
        : list.length < 3
          ? [...list, id]
          : list,
    );
  }

  function save() {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await setTop3(picked);
      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  const row = (candidate: Top3Candidate) => (
    <CandidateRow
      key={candidate.id}
      candidate={candidate}
      rank={picked.indexOf(candidate.id) + 1}
      full={picked.length >= 3}
      onToggle={() => toggle(candidate.id)}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <p id={hintId} className="text-sm text-muted-foreground">
        Tap in order. Overdue and due today are first.
      </p>
      {suggested.length > 0 ? (
        <ul aria-describedby={hintId} className="flex flex-col gap-2">
          {suggested.map(row)}
        </ul>
      ) : (
        <p className="rounded-[14px] bg-muted p-3.5 text-sm text-muted-foreground">
          Nothing is due or starred. Pick from all of Next.
        </p>
      )}

      {more !== null ? (
        <section aria-label="All of Next" className="flex flex-col gap-2">
          <h3 className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
            All of Next
          </h3>
          {more.length > 0 ? (
            <ul className="flex flex-col gap-2">{more.map(row)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing else in Next.
            </p>
          )}
        </section>
      ) : hasMore ? (
        <button
          type="button"
          onClick={loadMore}
          aria-disabled={loadingMore || undefined}
          className="flex h-11 items-center justify-center gap-1.5 text-sm font-semibold text-primary-text"
        >
          {loadingMore ? "Loading…" : "Pick from all of Next"}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      ) : null}

      <p
        aria-live="polite"
        className="min-h-5 text-[13px] font-semibold text-destructive"
      >
        {error ?? ""}
      </p>
      <button
        type="button"
        onClick={save}
        aria-disabled={pending || undefined}
        className="h-14 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase"
      >
        {pending
          ? "Saving…"
          : picked.length === 0
            ? "Clear top 3"
            : `Set top 3 · ${picked.length} of 3`}
      </button>
    </div>
  );
}

function CandidateRow({
  candidate,
  rank,
  full,
  onToggle,
}: {
  candidate: Top3Candidate;
  /** 1–3 when picked, 0 when not */
  rank: number;
  /** three are picked: the rest can't be added */
  full: boolean;
  onToggle: () => void;
}) {
  const picked = rank > 0;
  return (
    <li>
      <button
        type="button"
        aria-pressed={picked}
        aria-disabled={(!picked && full) || undefined}
        onClick={onToggle}
        className={cn(
          "flex min-h-14 w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left",
          picked
            ? "bg-primary text-primary-foreground"
            : "border border-track bg-surface",
          !picked && full && "opacity-60",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full font-display text-base font-extrabold",
            picked
              ? "bg-primary-foreground text-primary"
              : "border-2 border-border-strong",
          )}
        >
          {picked ? rank : ""}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] leading-snug font-semibold break-words">
            {candidate.title}
          </span>
          {candidate.meta ? (
            <span
              className={cn(
                "text-xs",
                picked ? "text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {candidate.meta}
            </span>
          ) : null}
        </span>
        {picked ? <span className="sr-only">, number {rank}</span> : null}
      </button>
    </li>
  );
}
