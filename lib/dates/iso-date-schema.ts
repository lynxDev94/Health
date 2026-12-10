import { z } from "zod";

/** "YYYY-MM-DD" for server-side validation (kept apart so client code never loads zod). */
export const isoDateSchema = z.iso.date();
