"use client";

import { useState } from "react";

import { saveTemplate, setActiveProgram } from "@/app/(app)/calendar/actions";
import {
  SESSION_LABELS,
  SESSION_TYPES,
  type SessionType,
} from "@/lib/workouts/constants";

import { useAction } from "./use-action";

export type TemplateDayValue = {
  weekday: number;
  type: SessionType | null;
  title: string;
  routineId: string | null;
  videoId: string | null;
  minutes: number | null;
  note: string;
};

type RoutineOption = { id: string; name: string; type: SessionType };
export type VideoOption = { id: string; title: string; minutes: number };

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const field =
  "h-11 rounded-xl border border-track bg-background px-2.5 text-base";

export function TemplateForm({
  programId,
  initial,
  routines,
  videos,
  isActive,
  activeName,
}: {
  programId: string;
  initial: TemplateDayValue[];
  routines: RoutineOption[];
  videos: VideoOption[];
  isActive: boolean;
  /** the program the calendar follows now */
  activeName: string | null;
}) {
  const [days, setDays] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();

  const update = (weekday: number, patch: Partial<TemplateDayValue>) => {
    setSaved(false);
    setDays((all) =>
      all.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)),
    );
  };

  const save = () =>
    run(
      () =>
        saveTemplate({
          programId,
          days: days.map((d) => ({
            weekday: d.weekday,
            type: d.type,
            title: d.title,
            routineId: d.type ? d.routineId : null,
            videoId: d.type === "follow_along" ? d.videoId : null,
            minutes: d.type ? d.minutes : null,
            note: d.note,
          })),
        }),
      () => setSaved(true),
    );

  return (
    <section
      aria-labelledby="template-heading"
      className="flex flex-col gap-2 rounded-[18px] bg-surface p-4"
    >
      <h2
        id="template-heading"
        className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground"
      >
        WEEKLY TEMPLATE
      </h2>
      <p className="text-xs text-muted-foreground">
        A suggestion for each weekday.{" "}
        {isActive
          ? "Saving updates today (unless started) and the days ahead; days you changed by hand stay."
          : "It's used once this program is active."}
      </p>
      <ol className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-x-8">
        {days.map((day) => {
          const name = DAYS[day.weekday - 1]!;
          return (
            <li
              key={day.weekday}
              className="flex flex-col gap-1.5 border-b border-border pb-3 last:border-b-0"
            >
              <p className="text-sm font-bold">{name}</p>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Type
                  <select
                    aria-label={`${name} type`}
                    value={day.type ?? ""}
                    onChange={(e) => {
                      const type = (e.target.value ||
                        null) as SessionType | null;
                      const routine = routines.find(
                        (r) => r.id === day.routineId,
                      );
                      update(day.weekday, {
                        type,
                        minutes: type ? (day.minutes ?? 45) : null,
                        // A routine of another type no longer fits the day.
                        ...(routine && routine.type !== type
                          ? { routineId: null }
                          : {}),
                        ...(type === "follow_along"
                          ? { routineId: null }
                          : { videoId: null }),
                      });
                    }}
                    className={field}
                  >
                    <option value="">Rest</option>
                    {SESSION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {SESSION_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </label>
                {day.type ? (
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Minutes
                    <input
                      aria-label={`${name} minutes`}
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={300}
                      value={day.minutes ?? ""}
                      onChange={(e) =>
                        update(day.weekday, {
                          minutes: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      className={field}
                    />
                  </label>
                ) : null}
                {day.type === "follow_along" ? (
                  <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
                    Video
                    <select
                      aria-label={`${name} video`}
                      value={day.videoId ?? ""}
                      onChange={(e) => {
                        const video = videos.find(
                          (v) => v.id === e.target.value,
                        );
                        update(day.weekday, {
                          videoId: video?.id ?? null,
                          title: video ? video.title.slice(0, 60) : "",
                          minutes: video ? video.minutes : day.minutes,
                        });
                      }}
                      className={field}
                    >
                      <option value="">Pick one when I start</option>
                      {videos.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.title} · {v.minutes} min
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {day.type && day.type !== "follow_along" ? (
                  <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
                    Routine
                    <select
                      aria-label={`${name} routine`}
                      value={day.routineId ?? ""}
                      onChange={(e) => {
                        const routine = routines.find(
                          (r) => r.id === e.target.value,
                        );
                        update(day.weekday, {
                          routineId: routine?.id ?? null,
                          type: routine?.type ?? day.type,
                          title: routine ? routine.name : day.title,
                        });
                      }}
                      className={field}
                    >
                      <option value="">No routine</option>
                      {routines.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {SESSION_LABELS[r.type]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {day.type ? (
                  <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
                    Title
                    <input
                      aria-label={`${name} title`}
                      value={day.title}
                      maxLength={60}
                      placeholder={SESSION_LABELS[day.type]}
                      onChange={(e) =>
                        update(day.weekday, { title: e.target.value })
                      }
                      className={field}
                    />
                  </label>
                ) : null}
                <label className="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
                  Note
                  <input
                    aria-label={`${name} note`}
                    value={day.note}
                    maxLength={120}
                    placeholder={day.type ? "" : "mobility 10 min"}
                    onChange={(e) =>
                      update(day.weekday, { note: e.target.value })
                    }
                    className={field}
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ol>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved && !isActive ? (
        // Saved but not active (another real program is): say so where Save was tapped.
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-muted px-3.5 py-2.5"
        >
          <p className="text-sm">
            {activeName
              ? `The calendar follows ${activeName}.`
              : "No program is active."}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setActiveProgram(programId))}
            className="h-11 rounded-full bg-primary px-3.5 text-[13px] font-bold text-primary-foreground disabled:opacity-50"
          >
            Make it active
          </button>
        </div>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={save}
        className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
      >
        {pending ? "Saving…" : saved ? "Saved" : "Save template"}
      </button>
    </section>
  );
}
