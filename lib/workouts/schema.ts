import { z } from "zod";

import {
  MANUAL_MAX_MINUTES,
  NOTE_MAX,
  SESSION_NOTES_MAX,
  SESSION_TYPES,
} from "./constants";
import { VIDEO_ID } from "@/lib/follow-along/types";

import { isYouTubeVideoUrl } from "./youtube";

export const uuidSchema = z.uuid();
export const exerciseIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9:_-]+$/);

export const sessionTypeSchema = z.enum(SESSION_TYPES);
export const videoIdSchema = z.string().regex(VIDEO_ID);

/** "62,5" (decimal comma) reads as 62.5; blank means unset. */
const nullableNumber = (schema: z.ZodNumber) =>
  z.preprocess((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return value;
    if (typeof value !== "string") return value;
    const trimmed = value.trim().replace(",", ".");
    return trimmed === "" ? null : Number(trimmed);
  }, schema.nullable());

export const setValuesSchema = z.object({
  setId: uuidSchema,
  weightKg: nullableNumber(z.number().min(0).max(1000).multipleOf(0.25)),
  reps: nullableNumber(z.number().int().min(0).max(1000)),
  done: z.boolean(),
});

export const noteSchema = z.string().trim().max(NOTE_MAX);

export const timedConfigSchema = z.object({
  rounds: z.number().int().min(1).max(100),
  workSeconds: z.number().int().min(5).max(3600),
  restSeconds: z.number().int().min(0).max(3600),
});

const youtubeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    isYouTubeVideoUrl,
    "Paste a YouTube video link (youtube.com/watch… or youtu.be/…).",
  );

export const finishSchema = z.object({
  sessionId: uuidSchema,
  rpe: z.number().int().min(1).max(10),
  notes: z.string().trim().max(SESSION_NOTES_MAX).optional(),
  /** active seconds measured by the timer; the server caps it at wall-clock time */
  activeSeconds: z.number().int().min(0).max(86_400).optional(),
  /** end time the user confirmed for a session left open over 4 hours */
  endedAt: z.iso.datetime({ offset: true }).optional(),
  timed: timedConfigSchema.optional(),
  youtubeUrl: z.union([youtubeUrlSchema, z.literal("")]).optional(),
});

export type FinishInput = z.input<typeof finishSchema>;

export const manualLogSchema = z.object({
  sessionId: uuidSchema,
  durationMinutes: z
    .number()
    .int("Enter whole minutes.")
    .min(1, "Enter how many minutes you trained.")
    .max(MANUAL_MAX_MINUTES, `At most ${MANUAL_MAX_MINUTES} minutes.`),
  rpe: z.number().int().min(1).max(10),
  notes: z.string().trim().max(SESSION_NOTES_MAX).optional(),
  youtubeUrl: z.union([youtubeUrlSchema, z.literal("")]).optional(),
});

export type ManualLogInput = z.input<typeof manualLogSchema>;

export const searchQuerySchema = z.string().trim().min(2).max(60);

/** Session types that open as a draft: a timer or stopwatch, created on Start. */
export const DRAFT_TYPES = [
  "kettlebell",
  "boxing",
  "conditioning",
  "mobility",
  "youtube",
] as const;
export const draftTypeSchema = z.enum(DRAFT_TYPES);
export type DraftType = z.infer<typeof draftTypeSchema>;

/** What a draft session screen holds until Start: its type, plan and setup. */
export const draftSchema = z.object({
  type: draftTypeSchema,
  plannedSessionId: uuidSchema.nullable(),
  timed: timedConfigSchema.nullable(),
  youtubeUrl: z.union([youtubeUrlSchema, z.literal("")]).optional(),
});

export type DraftInput = z.input<typeof draftSchema>;

/** "Log without timer" on a draft: the session is created and finished at once. */
export const draftManualLogSchema = manualLogSchema
  .omit({ sessionId: true })
  .extend({ draft: draftSchema });

export type DraftManualLogInput = z.input<typeof draftManualLogSchema>;

/** Logging a timer session left unfinished (Today's card): minutes and how hard. */
export const unfinishedLogSchema = manualLogSchema.pick({
  sessionId: true,
  durationMinutes: true,
  rpe: true,
});

export type UnfinishedLogInput = z.input<typeof unfinishedLogSchema>;
