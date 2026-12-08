// Pure and dependency-free: also imported by scripts/exercises/generate.mjs (Node type stripping).

export const MOVEMENT_PATTERNS = [
  "push_horizontal",
  "push_vertical",
  "pull_horizontal",
  "pull_vertical",
  "squat",
  "hinge",
  "lunge",
  "carry",
  "core",
  "conditioning",
  "mobility",
] as const;

export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

/** Squat, hinge and lunge load the legs: bigger jumps in the progression rules. */
export const LOWER_BODY_PATTERNS: readonly MovementPattern[] = [
  "squat",
  "hinge",
  "lunge",
];

export type PatternInput = {
  name: string;
  bodyPart: string;
  target: string;
  equipment: string;
};

type Rule = { test: RegExp; pattern: MovementPattern };

// Name keywords win over body part: they describe the movement itself.
// Order matters: earlier rules are more specific.
const NAME_RULES: readonly Rule[] = [
  {
    test: /stretch|mobility|foam roll|\broll(ing)?\b|yoga|circles?\b/,
    pattern: "mobility",
  },
  { test: /farmer|carry|suitcase walk|waiter walk/, pattern: "carry" },
  {
    test: /burpee|jumping jack|mountain climber|battling rope|jump rope|skater|sprint|\brun(ning)?\b|high knee|bike|ergometer|skierg|elliptical|stepmill|shadow ?box/,
    pattern: "conditioning",
  },
  {
    test: /turkish get ?up|plank|crunch|sit-?up|russian twist|wood ?chop|pallof|dead bug|hollow|v-?up|leg raise|knee raise|rollout|ab wheel/,
    pattern: "core",
  },
  { test: /lunge|split squat|step-?up|bulgarian/, pattern: "lunge" },
  {
    test: /deadlift|good ?morning|swing|hip thrust|glute bridge|\bbridge\b|hyperextension|back extension|pull ?through|\bclean\b|snatch|kettlebell high pull/,
    pattern: "hinge",
  },
  { test: /squat|leg press|hack|wall sit|pistol/, pattern: "squat" },
  {
    test: /pull-?up|chin-?up|pulldown|pull-?down|pullover|muscle up/,
    pattern: "pull_vertical",
  },
  {
    test: /\brow\b|rear delt|reverse fly|face pull|renegade/,
    pattern: "pull_horizontal",
  },
  {
    test: /push-?up|bench press|chest press|floor press|\bfly\b|flye/,
    pattern: "push_horizontal",
  },
  {
    test: /overhead press|shoulder press|military press|push press|\bjerk\b|arnold press|\bdip\b|dips\b|handstand|pike/,
    pattern: "push_vertical",
  },
];

/**
 * Best-guess movement pattern from the dataset's fields. Returns null for
 * isolation work (curls, extensions, calves, forearms) that has no main pattern;
 * swaps then match on the target muscle alone.
 */
export function movementPattern(input: PatternInput): MovementPattern | null {
  const name = input.name.toLowerCase();
  const bodyPart = input.bodyPart.toLowerCase();
  const target = input.target.toLowerCase();

  if (bodyPart === "cardio") return "conditioning";
  if (bodyPart === "neck") return "mobility";
  if (input.equipment.toLowerCase() === "roller") return "mobility";

  for (const rule of NAME_RULES) {
    if (rule.test.test(name)) return rule.pattern;
  }

  switch (bodyPart) {
    case "waist":
      return "core";
    case "chest":
      return "push_horizontal";
    case "shoulders":
      return /raise|press/.test(name) ? "push_vertical" : null;
    case "back":
      if (target === "lats") return "pull_vertical";
      if (target === "upper back") return "pull_horizontal";
      if (target === "spine") return "hinge";
      return null;
    case "upper legs":
      if (target === "quads") return "squat";
      if (target === "glutes" || target === "hamstrings") return "hinge";
      return null;
    default:
      return null;
  }
}
