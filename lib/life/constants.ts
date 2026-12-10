import type { LifeList } from "@/lib/rules/gtd/effective-list";

// Limits match the checks in supabase/migrations/20261215000001_life.sql.
export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 4000;
export const WAITING_FOR_MAX = 80;
export const PROJECT_NAME_MAX = 80;
export const PROJECT_NOTES_MAX = 4000;
export const TAG_NAME_MAX = 32;
export const NOTE_TITLE_MAX = 120;
export const NOTE_BODY_MAX = 20000;
// supabase/migrations/20261219000001_life_checklist_project_delete.sql
export const CHECKLIST_TEXT_MAX = 200;
export const CHECKLIST_MAX = 50;

export const PROJECT_STATUSES = ["active", "someday", "done"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  someday: "Someday",
  done: "Done",
};

export const LIST_LABELS: Record<LifeList, string> = {
  inbox: "Inbox",
  next: "Next",
  waiting: "Waiting",
  scheduled: "Scheduled",
  someday: "Someday",
};

/** "Show completed" looks this far back. */
export const COMPLETED_DAYS = 14;

/** Nudge moves the follow-up this many days on. */
export const NUDGE_DAYS = 3;
