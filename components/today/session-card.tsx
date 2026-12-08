import Link from "next/link";

import type { IsoDate } from "@/lib/dates/iso-date";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { SESSION_LABELS } from "@/lib/workouts/constants";
import { forgottenSessionWarning } from "@/lib/workouts/forgotten-session";
import {
  type SessionRow,
  getActiveSession,
  getSessionsOn,
} from "@/lib/workouts/queries";

/** Loads today's workout on its own so the rest of Today doesn't wait for it. */
export async function TodaySession({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const [active, todays] = await Promise.all([
    getActiveSession(userId),
    getSessionsOn(userId, today),
  ]);
  const finished = todays.filter((s) => s.ended_at !== null);
  const warning = active ? forgottenSessionWarning(active.started_at) : null;
  return <SessionCard active={active} finished={finished} warning={warning} />;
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
};

export function SessionCard({ active, finished, warning }: SessionCardProps) {
  const latest = finished[0];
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

  const content = active
    ? {
        eyebrow: "Today · in progress",
        title: SESSION_LABELS[active.type],
        summary: warning ?? "Pick up where you left off.",
        href: `/train/${active.id}`,
        action: "Resume workout",
      }
    : latest
      ? {
          eyebrow: `Today · done · ${Math.round(minutes)} min`,
          title: finished.map((s) => SESSION_LABELS[s.type]).join(" + "),
          summary: `${finished.length === 1 && latest.rpe !== null ? `RPE ${latest.rpe} · ` : ""}load ${load}`,
          href: "/train",
          action: "Start another",
        }
      : {
          eyebrow: "Today · no session yet",
          title: "Train",
          summary: "Gym, kettlebell, boxing, mobility or a YouTube class.",
          href: "/train",
          action: "Start a workout",
        };

  return (
    <section
      aria-label="Today's session"
      className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground"
    >
      <span className="text-xs font-bold tracking-[0.1em] uppercase">
        {content.eyebrow}
      </span>
      <h2 className="line-clamp-1 font-display text-5xl leading-[0.9] font-extrabold uppercase">
        {content.title}
      </h2>
      <p className="text-sm font-medium">{content.summary}</p>
      <Link
        href={content.href}
        className="flex h-13 items-center justify-center rounded-button bg-primary-foreground text-base font-semibold text-primary"
      >
        {content.action}
      </Link>
    </section>
  );
}
