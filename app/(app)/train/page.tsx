import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Column, Columns } from "@/components/layout/columns";
import { StartPlannedButton } from "@/components/calendar/start-planned-button";
import { UnfinishedSessionCard } from "@/components/today/unfinished-session-card";
import { SessionMenu } from "@/components/workouts/session-menu";
import { StartSession } from "@/components/workouts/start-session";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { editWindow, isInEditWindow } from "@/lib/rules/dates/edit-window";
import { getRoutines } from "@/lib/planning/queries";
import { getTodayWeek } from "@/lib/planning/today";
import { buildGymChoices } from "@/lib/workouts/gym-choices";
import { planLabel } from "@/lib/planning/view-model";
import { sessionLoad } from "@/lib/rules/workouts/session-load";
import { startedDayText } from "@/lib/rules/workouts/unfinished-session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { SESSION_LABELS, SESSION_TYPES } from "@/lib/workouts/constants";
import { forgottenSessionWarning } from "@/lib/workouts/forgotten-session";
import { getOpenSession } from "@/lib/workouts/open-session";
import { getRecentSessions } from "@/lib/workouts/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Train · Health" };

export default async function TrainPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const [open, recent, week, routines] = await Promise.all([
    getOpenSession(user.id),
    getRecentSessions(user.id, 8),
    getTodayWeek(today),
    createClient().then(getRoutines),
  ]);
  const doneToday = week.finished.some((s) => s.date === today);
  const plannedToday = week.planned.find(
    (row) =>
      row.date === today && row.type !== null && row.status === "planned",
  );
  const gymChoices = buildGymChoices({
    planned: doneToday ? undefined : plannedToday,
    routines,
  });
  const active = open?.session ?? null;
  const forgotten = active ? forgottenSessionWarning(active.started_at) : null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[0.02em]">
          TRAIN
        </h1>
        <Link
          href="/train/routines"
          className="flex min-h-11 items-center px-2 text-sm font-semibold text-primary-text"
        >
          Routines
        </Link>
      </header>

      <Columns>
        <Column>
          {active && open?.unfinished ? (
            // Left open over 12 hours: the same card as Today, never "Resume".
            <UnfinishedSessionCard
              label="Workout not finished"
              after="train"
              sessionId={active.id}
              type={active.type}
              startedText={startedDayText(active.date as IsoDate, today)}
              prefillMinutes={open.unfinished.prefillMinutes}
            />
          ) : active ? (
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
            <>
              {plannedToday && !doneToday ? (
                <section
                  aria-label="Today's plan"
                  className="flex items-center justify-between gap-3 rounded-[18px] bg-surface p-4"
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
                      TODAY&apos;S PLAN
                    </span>
                    <span className="block truncate text-sm font-semibold">
                      {planLabel(plannedToday)}
                    </span>
                  </span>
                  <StartPlannedButton className="h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">
                    Start
                  </StartPlannedButton>
                </section>
              ) : null}
              <StartSession types={SESSION_TYPES} gymChoices={gymChoices} />
            </>
          )}
        </Column>
        <Column>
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
                    <span className="ml-auto text-muted-foreground">
                      {Math.round((s.duration_seconds ?? 0) / 60)} min
                      {s.rpe !== null && s.duration_seconds !== null
                        ? ` · load ${sessionLoad({ rpe: s.rpe, durationSeconds: s.duration_seconds })}`
                        : null}
                    </span>
                    <SessionMenu
                      sessionId={s.id}
                      label={`${SESSION_LABELS[s.type]} · ${formatDate(s.date)}`}
                      canSaveRoutine={s.type === "gym" || s.routine_id !== null}
                      date={s.date}
                      dateWindow={
                        isInEditWindow(s.date, today) ? editWindow(today) : null
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </Column>
      </Columns>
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
