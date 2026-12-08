import { z } from "zod";

import { MIN_WATCHED_SECONDS } from "@/lib/rules/follow-along/library";
import {
  MANUAL_MAX_MINUTES,
  SESSION_NOTES_MAX,
} from "@/lib/workouts/constants";

import { VIDEO_ID, VIDEO_KINDS, VIDEO_LEVELS, VIDEO_TAGS } from "./types";

export const addVideoSchema = z.object({
  url: z.string().trim().min(1, "Paste a YouTube link.").max(500),
  kind: z.enum(VIDEO_KINDS),
  level: z.enum(VIDEO_LEVELS),
  minutes: z
    .number({ error: "Enter the length in minutes." })
    .int("Enter whole minutes.")
    .min(1, "Enter the length in minutes.")
    .max(300, "At most 300 minutes."),
  tags: z.array(z.enum(VIDEO_TAGS)).max(VIDEO_TAGS.length).default([]),
});
export type AddVideoInput = z.input<typeof addVideoSchema>;

/** Done on a follow-along: the time it played here, or minutes typed in. */
export const followAlongLogSchema = z.object({
  videoId: z.string().regex(VIDEO_ID),
  logged: z.discriminatedUnion("how", [
    z.object({
      how: z.literal("played"),
      seconds: z
        .number()
        .int()
        .min(
          MIN_WATCHED_SECONDS,
          "Less than a minute played: enter the minutes.",
        )
        .max(86_400),
    }),
    z.object({
      how: z.literal("entered"),
      minutes: z
        .number()
        .int("Enter whole minutes.")
        .min(1, "Enter how many minutes you followed along.")
        .max(MANUAL_MAX_MINUTES, `At most ${MANUAL_MAX_MINUTES} minutes.`),
    }),
  ]),
  rpe: z.number().int().min(1).max(10),
  notes: z.string().trim().max(SESSION_NOTES_MAX).optional(),
});
export type FollowAlongLogInput = z.input<typeof followAlongLogSchema>;
