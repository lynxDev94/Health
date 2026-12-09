import { z } from "zod";

import { canonicalTimeZone } from "@/lib/dates/time-zone";
import { MAX_DAY_START_HOUR } from "@/lib/rules/dates/day-start-hours";
import { ACCENTS, COLOR_MODES } from "@/lib/theme/accents";

/** One tap in Settings changes one of these; each is saved on its own. */
export const appearanceSchema = z.union([
  z.object({ accent: z.enum(ACCENTS) }),
  z.object({ colorMode: z.enum(COLOR_MODES) }),
]);
export type AppearanceChange = z.infer<typeof appearanceSchema>;

/** Stored as `Intl` names it, so it always matches an option in Settings. */
export const timeZoneSchema = z
  .string()
  .max(64)
  .transform((zone, context) => {
    const name = canonicalTimeZone(zone);
    if (name) return name;
    context.addIssue({
      code: "custom",
      message: "Pick a time zone from the list.",
    });
    return z.NEVER;
  });

/** The local hour a new day starts, 00:00–06:00. */
export const dayStartHourSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_DAY_START_HOUR, "Pick a time from 00:00 to 06:00.");
