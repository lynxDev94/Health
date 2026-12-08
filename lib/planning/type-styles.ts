import type { SessionType } from "@/lib/workouts/constants";

/** Literal class names so Tailwind finds them. */
export const TYPE_DOT: Record<SessionType, string> = {
  gym: "bg-type-gym",
  kettlebell: "bg-type-kettlebell",
  boxing: "bg-type-boxing",
  conditioning: "bg-type-conditioning",
  youtube: "bg-type-conditioning",
  mobility: "bg-type-mobility",
  follow_along: "bg-type-mobility",
};
export const TYPE_OUTLINE: Record<SessionType, string> = {
  gym: "border-type-gym",
  kettlebell: "border-type-kettlebell",
  boxing: "border-type-boxing",
  conditioning: "border-type-conditioning",
  youtube: "border-type-conditioning",
  mobility: "border-type-mobility",
  follow_along: "border-type-mobility",
};
