export const SESSION_TYPES = [
  "gym",
  "kettlebell",
  "boxing",
  "conditioning",
  "mobility",
  "youtube",
  "follow_along",
] as const;

export type SessionType = (typeof SESSION_TYPES)[number];

/** Types a routine (a list of exercises) can have: not a follow-along video. */
export const ROUTINE_TYPES = SESSION_TYPES.filter(
  (t): t is Exclude<SessionType, "follow_along"> => t !== "follow_along",
);

export const SESSION_LABELS: Record<SessionType, string> = {
  gym: "Gym",
  kettlebell: "Kettlebell",
  boxing: "Shadowboxing",
  conditioning: "Conditioning",
  mobility: "Mobility",
  youtube: "YouTube",
  follow_along: "Follow-along",
};

/** How each session type is logged. */
export const SESSION_MODES: Record<
  SessionType,
  "sets" | "timed" | "stopwatch" | "video"
> = {
  gym: "sets",
  kettlebell: "timed",
  boxing: "timed",
  conditioning: "timed",
  mobility: "stopwatch",
  youtube: "stopwatch",
  follow_along: "video",
};

export type TimedDefaults = {
  rounds: number;
  workSeconds: number;
  restSeconds: number;
};

export const TIMED_DEFAULTS: Record<
  "kettlebell" | "boxing" | "conditioning",
  TimedDefaults
> = {
  boxing: { rounds: 6, workSeconds: 180, restSeconds: 60 },
  kettlebell: { rounds: 10, workSeconds: 40, restSeconds: 20 },
  conditioning: { rounds: 8, workSeconds: 30, restSeconds: 30 },
};

export const DEFAULT_REST_SECONDS = 90;
export const REST_STEP_SECONDS = 15;
export const DEFAULT_TARGET_SETS = 3;
export const NOTE_MAX = 500;
export const SESSION_NOTES_MAX = 2000;
export const MAX_EXERCISES_PER_SESSION = 30;
export const MAX_SETS_PER_EXERCISE = 20;

export const MOVEMENT_LABELS: Record<string, string> = {
  push_horizontal: "Horizontal push",
  push_vertical: "Vertical push",
  pull_horizontal: "Horizontal pull",
  pull_vertical: "Vertical pull",
  squat: "Squat",
  hinge: "Hinge",
  lunge: "Lunge",
  carry: "Carry",
  core: "Core",
  conditioning: "Conditioning",
  mobility: "Mobility",
};

/** Messages for finish-time problems, shared by the finish form and the action. */
export const FINISH_TIME_ERRORS = {
  "confirm-end":
    "This session has been open over 4 hours. Confirm when you finished.",
  "end-before-start": "The end time must be after the start.",
  "end-in-future": "The end time can't be in the future.",
} as const;

/** A session logged without the timer (a class done without the app): 1 min to 6 h. */
export const MANUAL_MAX_MINUTES = 360;
