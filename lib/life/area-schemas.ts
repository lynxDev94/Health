import { z } from "zod";

import { AREA_COLORS, AREA_NAME_MAX } from "./areas";

// Server-side validation, kept out of lib/life/areas.ts so client screens don't load zod.

/** One line, trimmed, 1–30 characters (the database checks the same). */
export const areaNameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "Give the area a name.")
      .max(AREA_NAME_MAX, `Keep it under ${AREA_NAME_MAX} characters.`),
  );

export const areaColorSchema = z.enum(AREA_COLORS, { error: "Pick a colour." });
