import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type IsoMonth,
  isIsoMonth,
  monthOf,
} from "@/lib/rules/plan/month-grid";

/** `?month=2027-01` as a month, else today's month. */
export function monthParam(value: unknown, today: IsoDate): IsoMonth {
  return typeof value === "string" && isIsoMonth(value)
    ? value
    : monthOf(today);
}
