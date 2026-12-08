import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { StartSession } from "@/components/workouts/start-session";
import { requireAppUser } from "@/lib/auth/session";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { SESSION_LABELS, SESSION_TYPES } from "@/lib/workouts/constants";
import { forgottenSessionWarning } from "@/lib/workouts/forgotten-session";
import { getActiveSession, getRecentSessions } from "@/lib/workouts/queries";

export const metadata: Metadata = { title: "Train · Health" };

export default async function TrainPage() {
  const user = await requireAppUser();
  const [active, recent] = await Promise.all([
    getActiveSession(user.id),
    getRecentSessions(user.id, 8),
  ]);
  const forgotten = active ? forgottenSessionWarning(active.started_at) : null;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[0.02em]">
        TRAIN
      </h1>

      {active ? (
        <section
          aria-label="Workout in progress"
          className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground"
        >
          <span className="text-xs font-bold tracking-[0.1em] uppercase">
            In progress
          </span>
          <h2 className="font-display text-5xl leading-[0.9] font-extrabold uppercase">
            {SESSION_LABELS[active.type]}
          </h2>
          <p className="text-sm font-medium">
            Started {formatTime(active.started_at, user.timezone)}
          </p>
          {forgotten ? (
            <p className="flex items-start gap-1.5 text-sm font-semibold">
              <TriangleAlert
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {forgotten}
            </p>
          ) : null}
          <Link
            href={`/train/${active.id}`}
            className="flex h-13 items-center justify-center rounded-button bg-primary-foreground text-base font-semibold text-primary"
          >
            Resume workout
          </Link>
        </section>
      ) : (
        <StartSession types={SESSION_TYPES} />
      )}

      {recent.length > 0 ? (
        <section
          aria-labelledby="recent-heading"
          className="flex flex-col gap-1.5"
        >
          <h2
            id="recent-heading"
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
          >
            RECENT
          </h2>
          <ul className="rounded-[18px] bg-surface px-3.5">
            {recent.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0"
              >
                <span>
                  <span className="font-semibold">
                    {SESSION_LABELS[s.type]}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatDate(s.date)}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  {Math.round((s.duration_seconds ?? 0) / 60)} min
                  {s.rpe !== null && s.duration_seconds !== null
                    ? ` · load ${sessionLoad({ rpe: s.rpe, durationSeconds: s.duration_seconds })}`
                    : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
