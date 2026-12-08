import type { Metadata } from "next";
import { AlertTriangle, Check, X } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/calendar/back-link";
import { SwapActions } from "@/components/calendar/swap-actions";
import { CoachNoteSlot } from "@/components/workouts/coach-note-slot";
import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { VERDICT_LABELS } from "@/lib/planning/constants";
import {
  parseSwapOption,
  swapOptionKey,
  swapReasonSchema,
} from "@/lib/planning/schema";
import { startTargetKg } from "@/lib/planning/start-targets";
import { SWAP_PROBLEMS, evaluateSwap } from "@/lib/planning/swap";
import {
  changeText,
  checkLines,
  verdictSummary,
} from "@/lib/planning/verdict-text";
import { weekdayName } from "@/lib/planning/view-model";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { SESSION_LABELS } from "@/lib/workouts/constants";
import { formatKg } from "@/lib/workouts/format";
import { getHistories } from "@/lib/workouts/queries";

export const metadata: Metadata = { title: "Swap verdict · Health" };

const TONE = {
  ok: "border-track bg-surface",
  ok_with_change: "border-warning-border bg-warning-surface",
  bad: "border-destructive bg-surface",
} as const;

const STATUS_ICON = {
  ok: (
    <Check
      size={16}
      strokeWidth={3}
      aria-label="ok"
      className="text-foreground"
    />
  ),
  warn: (
    <AlertTriangle size={16} aria-label="warning" className="text-warning" />
  ),
  bad: (
    <X
      size={16}
      strokeWidth={3}
      aria-label="problem"
      className="text-destructive"
    />
  ),
};

export default async function SwapVerdictPage({
  params,
  searchParams,
}: PageProps<"/calendar/swap/[date]/verdict">) {
  const { date: param } = await params;
  const parsedDate = isoDateSchema.safeParse(param);
  if (!parsedDate.success) notFound();
  const date = parsedDate.data;

  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  const query = await searchParams;
  const choice = parseSwapOption(
    typeof query.option === "string" ? query.option : undefined,
  );
  const reasonParse = swapReasonSchema.safeParse(query.reason);
  const reason = reasonParse.success ? reasonParse.data : null;
  const minutesValue = Number(query.minutes);
  const minutes =
    Number.isInteger(minutesValue) && minutesValue >= 5 && minutesValue <= 300
      ? minutesValue
      : 45;
  if (!choice) redirect(`/calendar/swap/${date}`);

  const supabase = await createClient();
  const evaluated = await evaluateSwap(
    supabase,
    { date, choice, reason, minutes },
    today,
  );
  const backParams = new URLSearchParams({
    option: swapOptionKey(choice),
    minutes: String(minutes),
  });
  if (reason) backParams.set("reason", reason);
  const backHref = `/calendar/swap/${date}?${backParams.toString()}`;

  if (!evaluated.ok) {
    return (
      <div className="flex flex-col gap-4">
        <header className="flex items-center gap-2">
          <BackLink href={backHref} label="Back to swap" />
          <h1 className="font-display text-[30px] leading-none font-extrabold">
            CAN&apos;T SWAP
          </h1>
        </header>
        <p role="alert" className="text-sm">
          {SWAP_PROBLEMS[evaluated.problem]}
        </p>
      </div>
    );
  }

  const { result, target, routine, moveTo } = evaluated.swap;
  const lines = checkLines(result);
  const eyebrow = [
    weekdayName(date),
    target.type
      ? (target.title ?? SESSION_LABELS[target.type])
      : moveTo
        ? `moved to ${weekdayName(moveTo.date)}`
        : "rest",
    target.minutes ? `${target.minutes} min` : null,
  ]
    .filter(Boolean)
    .join(" · ")
    .toUpperCase();

  const histories = routine
    ? await getHistories(
        user.id,
        routine.exercises.map((e) => e.exerciseId),
      )
    : new Map();

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2">
        <BackLink href={backHref} label="Back to swap" />
        <div className="min-w-0">
          <h1 className="font-display text-[30px] leading-none font-extrabold">
            PLAN CHECK
          </h1>
          <p className="truncate text-xs font-semibold tracking-[0.06em] text-muted-foreground">
            {eyebrow}
          </p>
        </div>
      </header>

      <section
        aria-label="Verdict"
        className={cn(
          "flex flex-col gap-3 rounded-[18px] border p-4",
          TONE[result.verdict],
        )}
      >
        <h2 className="font-display text-[26px] leading-none font-extrabold uppercase">
          {VERDICT_LABELS[result.verdict]}
        </h2>
        <p className="text-sm text-foreground-soft">{verdictSummary(result)}</p>
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.key} className="flex items-start gap-2.5 text-sm">
              <span className="mt-0.5 shrink-0">
                {STATUS_ICON[line.status]}
              </span>
              <span>
                <b>{line.label}</b>
                <span className="text-muted-foreground"> · {line.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <CoachNoteSlot note={null} />
      </section>

      {result.changes.length > 0 ? (
        <section
          aria-labelledby="change-heading"
          className="flex flex-col gap-1.5"
        >
          <h2
            id="change-heading"
            className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground"
          >
            SUGGESTED CHANGE
          </h2>
          {result.changes.map((change) => (
            <p
              key={change.plannedSessionId}
              className="rounded-[14px] bg-surface p-3.5 text-sm"
            >
              {changeText(change)}
            </p>
          ))}
        </section>
      ) : null}

      {routine && routine.exercises.length > 0 ? (
        <section
          aria-labelledby="session-heading"
          className="flex flex-col gap-1.5"
        >
          <h2
            id="session-heading"
            className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground"
          >
            {weekdayName(date).toUpperCase()} SESSION
          </h2>
          <ul className="rounded-[18px] bg-surface px-3.5">
            {routine.exercises.map((e) => {
              const kg = startTargetKg({
                history: histories.get(e.exerciseId) ?? [],
                movementPattern: e.movementPattern,
                equipment: e.equipment,
                lighten: null,
              });
              return (
                <li
                  key={e.id}
                  className="flex justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0"
                >
                  <span className="font-semibold">{e.name}</span>
                  <span className="text-muted-foreground">
                    {e.targetSets} × {e.targetReps}
                    {kg ? ` · ${formatKg(kg)} kg` : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <SwapActions
        input={{ date, choice, reason, minutes }}
        verdict={result.verdict}
        changeDay={
          result.changes[0] ? weekdayName(result.changes[0].date) : null
        }
        backHref={backHref}
      />
    </div>
  );
}
