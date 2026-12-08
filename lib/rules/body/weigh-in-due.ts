import type { IsoDate } from "@/lib/dates/iso-date";
import { isoWeekday, startOfIsoWeek } from "@/lib/dates/iso-date-math";

import { assertInt } from "../guards";

/**
 * Due from the weigh-in weekday until a weigh-in is logged that ISO week.
 * `weekday` is ISO: 1 = Monday … 7 = Sunday.
 */
export function isWeighInDue(input: {
  today: IsoDate;
  weekday: number;
  lastWeighIn: IsoDate | null;
}): boolean {
  assertInt("weekday", input.weekday, 1, 7);
  if (isoWeekday(input.today) < input.weekday) return false;
  return (
    input.lastWeighIn === null ||
    input.lastWeighIn < startOfIsoWeek(input.today)
  );
}
