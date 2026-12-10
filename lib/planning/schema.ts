import { z } from "zod";

import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { SWAP_REASONS } from "@/lib/rules/planning/types";
import {
  MANUAL_MAX_MINUTES,
  ROUTINE_TYPES,
  SESSION_TYPES,
} from "@/lib/workouts/constants";
import { videoIdSchema } from "@/lib/workouts/schema";

const count = (max: number) => z.number().int().min(0).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value ? value : null));

export const uuidSchema = z.uuid();
export const programNameSchema = z.string().trim().min(1).max(60);
export const routineNameSchema = z.string().trim().min(1).max(60);
export const sessionTypeSchema = z.enum(SESSION_TYPES);
export const routineTypeSchema = z.enum(ROUTINE_TYPES);
export const swapReasonSchema = z.enum(SWAP_REASONS);

export const targetsSchema = z.object({
  programId: uuidSchema,
  strength: count(14),
  conditioning: count(14),
  mobility: count(14),
  load: count(10_000),
  push: count(7),
  pull: count(7),
  squat: count(7),
  hinge: count(7),
});
export type TargetsInput = z.input<typeof targetsSchema>;

export const templateDaySchema = z.object({
  weekday: z.number().int().min(1).max(7),
  type: sessionTypeSchema.nullable(),
  title: optionalText(60),
  routineId: uuidSchema.nullable(),
  /** follow-along days: the video, if one is chosen ahead */
  videoId: videoIdSchema.nullable().default(null),
  minutes: z.number().int().min(5).max(300).nullable(),
  note: optionalText(120),
});

export const templateSchema = z.object({
  programId: uuidSchema,
  days: z
    .array(templateDaySchema)
    .length(7)
    .refine(
      (days) => new Set(days.map((d) => d.weekday)).size === 7,
      "One entry per weekday.",
    ),
});
export type TemplateInput = z.input<typeof templateSchema>;

/** What a planned day is swapped for, as it travels in the verdict URL. */
export const swapChoiceSchema = z.union([
  z.object({ kind: z.literal("routine"), routineId: uuidSchema }),
  z.object({ kind: z.literal("type"), type: sessionTypeSchema }),
  z.object({ kind: z.literal("move") }),
  z.object({ kind: z.literal("rest") }),
]);
export type SwapChoice = z.infer<typeof swapChoiceSchema>;

export const swapInputSchema = z.object({
  date: isoDateSchema,
  choice: swapChoiceSchema,
  reason: swapReasonSchema.nullable(),
  minutes: z.number().int().min(5).max(300),
  withChange: z.boolean(),
});
export type SwapInput = z.input<typeof swapInputSchema>;

/** "routine:<uuid>", "type:boxing", "move" or "rest" from the swap screen's URL. */
export function parseSwapOption(value: string | undefined): SwapChoice | null {
  if (!value) return null;
  const [kind, rest] = value.split(":", 2);
  const candidate =
    kind === "routine"
      ? { kind, routineId: rest }
      : kind === "type"
        ? { kind, type: rest }
        : { kind };
  const parsed = swapChoiceSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export function swapOptionKey(choice: SwapChoice): string {
  switch (choice.kind) {
    case "routine":
      return `routine:${choice.routineId}`;
    case "type":
      return `type:${choice.type}`;
    default:
      return choice.kind;
  }
}

export const routineExerciseSchema = z.object({
  id: uuidSchema,
  targetSets: z.number().int().min(1).max(20),
  targetReps: z.number().int().min(1).max(100),
  restSeconds: z.number().int().min(0).max(600).nullable(),
});

export const missedLogSchema = z.object({
  plannedId: uuidSchema,
  durationMinutes: z.number().int().min(1).max(MANUAL_MAX_MINUTES),
  rpe: z.number().int().min(1).max(10),
});
export type MissedLogInput = z.input<typeof missedLogSchema>;
