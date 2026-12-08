import type { IsoDate } from "@/lib/dates/iso-date";
import type { SessionType } from "@/lib/workouts/constants";

export const FAMILIES = ["push", "pull", "squat", "hinge"] as const;
export type Family = (typeof FAMILIES)[number];

/** What a session counts toward in the weekly targets. */
export type Category = "strength" | "conditioning" | "mobility";

export type WeeklyTargets = {
  strength: number;
  conditioning: number;
  mobility: number;
  /** weekly load (RPE × minutes) */
  load: number;
  families: Record<Family, number>;
};

export type PlanStatus = "planned" | "skipped" | "moved";

/** A finished workout session, as the planning rules see it. */
export type DoneSession = {
  id: string;
  date: IsoDate;
  type: SessionType;
  load: number;
  /** families covered by at least one completed set */
  families: readonly Family[];
};

/** One planned day. type null = rest. */
export type PlannedDay = {
  id: string;
  date: IsoDate;
  type: SessionType | null;
  minutes: number | null;
  /** families of the planned routine's exercises */
  families: readonly Family[];
  status: PlanStatus;
};

export const SWAP_REASONS = [
  "gym_busy",
  "at_home",
  "low_energy",
  "short_on_time",
] as const;
export type SwapReason = (typeof SWAP_REASONS)[number];
