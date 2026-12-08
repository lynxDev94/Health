import type { SessionType } from "@/lib/workouts/constants";

import { type Category, FAMILIES, type Family } from "./types";

const FAMILY_BY_PATTERN: Readonly<Record<string, Family>> = {
  push_horizontal: "push",
  push_vertical: "push",
  pull_horizontal: "pull",
  pull_vertical: "pull",
  squat: "squat",
  lunge: "squat",
  hinge: "hinge",
};

/** Push = horizontal + vertical push, Pull = both pulls, Squat = squat + lunge, Hinge. */
export function familyOf(movementPattern: string | null): Family | null {
  if (movementPattern === null) return null;
  return FAMILY_BY_PATTERN[movementPattern] ?? null;
}

/** The distinct families of a list of movement patterns, in a fixed order. */
export function familiesOf(patterns: Iterable<string | null>): Family[] {
  const found = new Set<Family>();
  for (const pattern of patterns) {
    const family = familyOf(pattern);
    if (family) found.add(family);
  }
  return FAMILIES.filter((family) => found.has(family));
}

const CATEGORY_BY_TYPE: Readonly<Record<SessionType, Category>> = {
  gym: "strength",
  kettlebell: "strength",
  boxing: "conditioning",
  conditioning: "conditioning",
  youtube: "conditioning",
  mobility: "mobility",
  // The library is yoga, stretching and mobility for now (boxing videos later).
  follow_along: "mobility",
};

export function categoryOf(type: SessionType): Category {
  return CATEGORY_BY_TYPE[type];
}
