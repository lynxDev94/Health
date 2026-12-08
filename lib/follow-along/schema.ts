import { z } from "zod";

import { VIDEO_KINDS, VIDEO_LEVELS, VIDEO_TAGS } from "./types";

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
