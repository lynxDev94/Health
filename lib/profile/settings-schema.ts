import { z } from "zod";

import { canonicalTimeZone } from "@/lib/dates/time-zone";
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
