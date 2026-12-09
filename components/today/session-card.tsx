import Link from "next/link";

import { StartPlannedButton } from "@/components/calendar/start-planned-button";
import { UnfinishedSessionActions } from "@/components/today/unfinished-session-actions";
import type { IsoDate } from "@/lib/dates/iso-date";
import type { PlannedRow } from "@/lib/planning/queries";
import { getTodayWeek, getWeekNeedsSetup } from "@/lib/planning/today";
import { getGoalProfile } from "@/lib/profile/queries";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { startedDayText } from "@/lib/rules/workouts/unfinished-session";
import { SESSION_LABELS } from "@/lib/workouts/constants";
import { forgottenSessionWarning } from "@/lib/workouts/forgotten-session";
import { getOpenSession } from "@/lib/workouts/open-session";
import { type SessionRow, getSessionsOn } from "@/lib/workouts/queries";

/** Loads today's workout on its own so the rest of Today doesn't wait for it. */
export async function TodaySession({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  // The profile is already loaded for the calorie card (React cache): no extra query.
  const [open, todays, week, needsSetup, profile] = await Promise.all([
    getOpenSession(userId),
    getSessionsOn(userId, today),
    getTodayWeek(today),
    getWeekNeedsSetup(today),
    getGoalProfile(userId),
  ]);
  const setup = needsSetup ? { trainingDays: profile.trainingDays } : undefined;
  const finished = todays.filter((s) => s.ended_at !== null);
  const active = open?.session ?? null;
  const warning = active ? forgottenSessionWarning(active.started_at) : null;
  const unfinished =
    active && open?.unfinished
      ? {
          prefillMinutes: open.unfinished.prefillMinutes,
          startedText: startedDayText(active.date as IsoDate, today),
        }
      : null;
  const planned = week.planned.find((row) => row.date === today) ?? null;
  return (
    <SessionCard
      active={active}
      finished={finished}
      warning={warning}
      unfinished={unfinished}
      planned={planned}
      setup={setup}
    />
  );
}

export function TodaySessionSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading today's session"
      className="h-[193px] animate-pulse rounded-card bg-muted"
    />
  );
}

type SessionCardProps = {
  active: SessionRow | null;
  finished: SessionRow[];
  /** shown instead of the summary for a session left running */
  warning: string | null;
  /** a timer session open over 12 hours: log it or discard it */
  unfinished?: { prefillMinutes: number; startedText: string } | null;
  planned: PlannedRow | null;
  /** set when the weekly template has no training days yet */
  setup?: { trainingDays: number | null };
};

/** "Bench press 3×8 · Overhead press · Dips · +3" */
export function routineSummary(
  exercises: PlannedRow["routineExercises"],
): string {
  const [first, ...rest] = exercises;
  if (!first) return "No exercises yet.";
  const shown = rest.slice(0, 2).map((e) => e.name);
  const more = rest.length - shown.length;
  return [
    `${first.name} ${first.targetSets}×${first.targetReps}`,
    ...shown,
    ...(more > 0 ? [`+${more}`] : []),
  ].join(" · ");
}

type Content = {
  eyebrow: string;
  title: string;
  summary: string;
  action:
    | { kind: "link"; href: string; label: string }
    | { kind: "start" }
    | { kind: "unfinished"; sessionId: string; prefillMinutes: number };
  swapHref: string | null;
};

function content({
  active,
  finished,
  warning,
  unfinished,
  planned,
  setup,
}: SessionCardProps): Content {
  if (active && unfinished) {
    const label = SESSION_LABELS[active.type];
    return {
      eyebrow: "Not finished",
      title: label,
      summary: `You started ${label} ${unfinished.startedText}, not finished.`,
      action: {
        kind: "unfinished",
        sessionId: active.id,
        prefillMinutes: unfinished.prefillMinutes,
      },
      swapHref: null,
    };
  }
  if (active) {
    return {
      eyebrow: "Today · in progress",
      title: SESSION_LABELS[active.type],
      summary: warning ?? "Pick up where you left off.",
      action: {
        kind: "link",
        href: `/train/${active.id}`,
        label: "Resume workout",
      },
      swapHref: null,
    };
  }
  const latest = finished[0];
  if (latest) {
    const minutes =
      finished.reduce((sum, s) => sum + (s.duration_seconds ?? 0), 0) / 60;
    const load = finished.reduce(
      (sum, s) =>
        sum +
        (s.rpe !== null && s.duration_seconds !== null
          ? sessionLoad({ rpe: s.rpe, durationSeconds: s.duration_seconds })
          : 0),
      0,
    );
    return {
      eyebrow: `Today · done · ${Math.round(minutes)} min`,
      title: finished.map((s) => SESSION_LABELS[s.type]).join(" + "),
      summary: `${finished.length === 1 && latest.rpe !== null ? `Effort ${latest.rpe}/10 · ` : ""}training load ${load}`,
      action: { kind: "link", href: "/train", label: "Start another" },
      swapHref: null,
    };
  }
  if (setup) {
    const days = setup.trainingDays;
    return {
      eyebrow: "This week · nothing planned",
      title: "Set up your week",
      summary: days
        ? `Pick your ${days} training days, then Today shows each session.`
        : "Pick your training days, then Today shows each session.",
      action: {
        kind: "link",
        href: "/calendar/template",
        label: "Plan my week",
      },
      swapHref: null,
    };
  }
  if (planned?.type && planned.status === "planned") {
    const typeLabel = SESSION_LABELS[planned.type];
    return {
      eyebrow: [
        "Today",
        typeLabel,
        planned.minutes ? `${planned.minutes} min` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      title: planned.routineName ?? planned.title ?? typeLabel,
      summary: planned.routineId
        ? routineSummary(planned.routineExercises)
        : (planned.note ?? "Planned for today."),
      action: { kind: "start" },
      swapHref: `/calendar/swap/${planned.date}`,
    };
  }
  if (planned && planned.type === null) {
    return {
      eyebrow: "Today · rest",
      title: "Rest day",
      summary: planned.note ?? "Recover. A walk or some mobility still counts.",
      action: { kind: "link", href: "/train", label: "Train anyway" },
      swapHref: `/calendar/swap/${planned.date}`,
    };
  }
  return {
    eyebrow: "Today · no session yet",
    title: "Train",
    summary: "Gym, kettlebell, boxing, mobility or a YouTube class.",
    action: { kind: "link", href: "/train", label: "Start a workout" },
    swapHref: null,
  };
}

export function SessionCard(props: SessionCardProps) {
  const c = content(props);
  const button =
    "flex h-13 flex-1 items-center justify-center rounded-button bg-primary-foreground text-base font-semibold text-primary";
  return (
    <section
      aria-label="Today's session"
      className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground"
    >
      <span className="text-xs font-bold tracking-[0.1em] uppercase">
        {c.eyebrow}
      </span>
      <h2 className="line-clamp-1 font-display text-5xl leading-[0.9] font-extrabold uppercase">
        {c.title}
      </h2>
      <p className="line-clamp-2 text-sm font-medium">{c.summary}</p>
      {c.action.kind === "unfinished" ? (
        <UnfinishedSessionActions
          sessionId={c.action.sessionId}
          title={c.title}
          prefillMinutes={c.action.prefillMinutes}
          buttonClass={button}
        />
      ) : (
        <div className="flex gap-2">
          {c.action.kind === "start" ? (
            <StartPlannedButton className={button}>
              Start workout
            </StartPlannedButton>
          ) : (
            <Link href={c.action.href} className={button}>
              {c.action.label}
            </Link>
          )}
          {c.swapHref ? (
            <Link
              href={c.swapHref}
              className="flex h-13 items-center justify-center rounded-button border-2 border-primary-foreground px-5 text-base font-semibold"
            >
              Swap
            </Link>
          ) : null}
        </div>
      )}
    </section>
  );
}
