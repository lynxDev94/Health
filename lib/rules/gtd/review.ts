import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays, isoWeekday, startOfIsoWeek } from "@/lib/dates/iso-date-math";

import { effectiveList } from "./effective-list";
import { focusView, type FocusTask } from "./focus";
import { followUpState } from "./lists";

/**
 * Monday of the week being reviewed. Sunday ends the week; a review done on Monday
 * still counts for the week that just ended.
 */
export function reviewWeekStart(today: IsoDate): IsoDate {
  return isoWeekday(today) === 1 ? addDays(today, -7) : startOfIsoWeek(today);
}

/** The Focus card asking for the review: Sunday and Monday, until it's done. */
export function showReviewCard(today: IsoDate, reviewDone: boolean): boolean {
  const weekday = isoWeekday(today);
  return (weekday === 7 || weekday === 1) && !reviewDone;
}

/** "Coming in the next 2 weeks" on the Scheduled step. */
export const SCHEDULED_SOON_DAYS = 14;

type ReviewTask = FocusTask & {
  projectId: string | null;
  followUpDate: IsoDate | null;
};

export type ReviewCounts = {
  inbox: number;
  /** on Focus: top 3 and everything else starred, due or shown from today */
  focus: number;
  followUpDue: number;
  scheduledSoon: number;
  activeProjects: number;
  /** active projects with nothing in Next (a Someday project is never stuck) */
  stuckProjects: number;
  /** paused projects, to activate, keep or drop */
  somedayProjects: number;
  someday: number;
};

/** The numbers each review step shows, from the open tasks and the projects. */
export function reviewCounts(
  openTasks: readonly ReviewTask[],
  projects: readonly { id: string; status: string }[],
  today: IsoDate,
): ReviewCounts {
  const listOf = (task: ReviewTask) => effectiveList(task, today);
  const soon = addDays(today, SCHEDULED_SOON_DAYS);
  const focus = focusView(openTasks, today);
  const withNext = new Set(
    openTasks
      .filter((task) => task.projectId !== null && listOf(task) === "next")
      .map((task) => task.projectId),
  );
  const active = projects.filter((project) => project.status === "active");
  return {
    inbox: openTasks.filter((task) => listOf(task) === "inbox").length,
    focus: focus.top3.length + focus.also.length,
    followUpDue: openTasks.filter(
      (task) =>
        listOf(task) === "waiting" &&
        followUpState(task.followUpDate, today) === "due",
    ).length,
    scheduledSoon: openTasks.filter(
      (task) =>
        listOf(task) === "scheduled" &&
        task.showFrom !== null &&
        task.showFrom <= soon,
    ).length,
    activeProjects: active.length,
    stuckProjects: active.filter((project) => !withNext.has(project.id)).length,
    somedayProjects: projects.filter((project) => project.status === "someday")
      .length,
    someday: openTasks.filter((task) => listOf(task) === "someday").length,
  };
}
