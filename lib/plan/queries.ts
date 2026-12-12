import "server-only";

import { z } from "zod";

import { type IsoDate, isIsoDate } from "@/lib/dates/iso-date";
import { expandOccurrences } from "@/lib/rules/plan/occurrences";
import {
  type Occurrence,
  PLAN_COLORS,
  PLAN_REPEAT_KINDS,
  type PlanDayState,
  type PlanItem,
} from "@/lib/rules/plan/types";
import { createClient } from "@/lib/supabase/server";

/** More than two people's calendars will ever hold in one range; a guard, not a limit. */
const MAX_ITEMS = 2000;

/** "10:00:00" (Postgres time) → "10:00". */
const wallTimeSchema = z
  .string()
  .regex(/^\d{2}:\d{2}/)
  .transform((time) => time.slice(0, 5));

const itemRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  note: z.string().nullable(),
  color: z.enum(PLAN_COLORS),
  date: z.string(),
  all_day: z.boolean(),
  start_time: wallTimeSchema.nullable(),
  end_time: wallTimeSchema.nullable(),
  repeat_kind: z.enum(PLAN_REPEAT_KINDS),
  repeat_weekdays: z.array(z.number().int()).nullable(),
  repeat_until: z.string().nullable(),
  created_at: z.string(),
});

const stateRowSchema = z.object({
  item_id: z.string(),
  day: z.string(),
  state: z.enum(["done", "skipped"]),
});

const ITEM_COLUMNS =
  "id, title, note, color, date, all_day, start_time, end_time, repeat_kind, repeat_weekdays, repeat_until, created_at";

function toItem(row: z.infer<typeof itemRowSchema>): PlanItem {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    color: row.color,
    date: row.date,
    allDay: row.all_day,
    startTime: row.start_time,
    endTime: row.end_time,
    repeatKind: row.repeat_kind,
    repeatWeekdays: row.repeat_weekdays,
    repeatUntil: row.repeat_until,
    createdAt: row.created_at,
  };
}

/**
 * Every item day in [from, to]: the live items that can fall in the range (one-offs in
 * it, repeats started by its end and not ended before it) and their done / skipped days.
 */
export async function getPlanOccurrences(
  userId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<Occurrence[]> {
  // The dates go into a PostgREST filter string: only plain dates may.
  if (!isIsoDate(from) || !isIsoDate(to))
    throw new Error("Invalid Plan range.");
  const supabase = await createClient();
  const [items, states] = await Promise.all([
    supabase
      .from("plan_items")
      .select(ITEM_COLUMNS)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .lte("date", to)
      .or(`repeat_kind.neq.none,date.gte.${from}`)
      .or(`repeat_until.is.null,repeat_until.gte.${from}`)
      .order("date")
      .limit(MAX_ITEMS),
    supabase
      .from("plan_occurrences")
      .select("item_id, day, state")
      .eq("user_id", userId)
      .gte("day", from)
      .lte("day", to)
      .limit(MAX_ITEMS * 4),
  ]);
  if (items.error || states.error) throw new Error("Could not load Plan.");

  const planItems = z.array(itemRowSchema).parse(items.data).map(toItem);
  const dayStates: PlanDayState[] = z
    .array(stateRowSchema)
    .parse(states.data)
    .map((row) => ({ itemId: row.item_id, day: row.day, state: row.state }));
  return expandOccurrences(planItems, dayStates, from, to);
}
