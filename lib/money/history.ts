import type { IsoDate } from "@/lib/dates/iso-date";

/** Something History lists on a day: a transaction, or the salary that started a period. */
export type HistoryItem =
  | {
      type: "transaction";
      id: string;
      kind: "expense" | "income";
      amountCents: number;
      occurredOn: IsoDate;
      createdAt: string;
    }
  | { type: "salary"; id: string; amountCents: number; occurredOn: IsoDate };

export type DayGroup<T extends HistoryItem> = {
  date: IsoDate;
  /** expenses only */
  spentCents: number;
  items: T[];
};

/**
 * Items grouped by day, newest day first; inside a day the newest first, and the salary
 * that started the period last (it came first that day).
 */
export function groupByDay<T extends HistoryItem>(
  items: readonly T[],
): DayGroup<T>[] {
  const byDay = new Map<IsoDate, T[]>();
  for (const item of items) {
    const day = byDay.get(item.occurredOn);
    if (day) day.push(item);
    else byDay.set(item.occurredOn, [item]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, dayItems]) => ({
      date,
      spentCents: dayItems.reduce(
        (sum, item) =>
          item.type === "transaction" && item.kind === "expense"
            ? sum + item.amountCents
            : sum,
        0,
      ),
      items: [...dayItems].sort(newestFirst),
    }));
}

function newestFirst(a: HistoryItem, b: HistoryItem): number {
  if (a.type === "salary") return 1;
  if (b.type === "salary") return -1;
  return b.createdAt.localeCompare(a.createdAt);
}
