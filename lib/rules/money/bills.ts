import type { IsoDate } from "@/lib/dates/iso-date";

/**
 * Bills (24b): when they are due, and what Home's "Bills this period" card shows. The
 * next due day is also worked out in the database (money_bill_next_due) when a bill is
 * paid; billNextDue mirrors it and its tests are the specification for both.
 */

/** A bill's name, also its task's title after "Pay ". */
export const BILL_NAME_MAX = 60;

export const BILL_REPEATS = ["monthly", "every_2_months", "yearly"] as const;
export type BillRepeat = (typeof BILL_REPEATS)[number];

const MONTHS_BETWEEN: Record<BillRepeat, number> = {
  monthly: 1,
  every_2_months: 2,
  yearly: 12,
};

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `dueDay` in a month (1–12), or the month's last day when it is shorter. */
function dayInMonth(year: number, month: number, dueDay: number): IsoDate {
  const day = Math.min(dueDay, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first due day on or after `today` (a new bill's first task). */
export function billFirstDue(dueDay: number, today: IsoDate): IsoDate {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const thisMonth = dayInMonth(year, month, dueDay);
  if (thisMonth >= today) return thisMonth;
  return month === 12
    ? dayInMonth(year + 1, 1, dueDay)
    : dayInMonth(year, month + 1, dueDay);
}

/** The same month as `date`, on `dueDay` (the month's last day when shorter). */
export function withDueDay(date: IsoDate, dueDay: number): IsoDate {
  return dayInMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7)), dueDay);
}

/** The due day after `due`: one, two or twelve months on, on `dueDay`. */
export function billNextDue(
  due: IsoDate,
  dueDay: number,
  repeat: BillRepeat,
): IsoDate {
  const months =
    Number(due.slice(0, 4)) * 12 +
    (Number(due.slice(5, 7)) - 1) +
    MONTHS_BETWEEN[repeat];
  return dayInMonth(Math.floor(months / 12), (months % 12) + 1, dueDay);
}

export type BillForCard = {
  id: string;
  name: string;
  /** the open task's due day; null when the bill has no task in Life */
  taskDue: IsoDate | null;
  usualAmountCents: number | null;
};

export type BillPayment = {
  billId: string;
  amountCents: number;
  occurredOn: IsoDate;
};

export type BillRow =
  | {
      kind: "paid";
      billId: string;
      name: string;
      /** everything paid for it this period */
      amountCents: number;
      /** how many payments that is (a bill paid twice in one period shows both) */
      payments: number;
      /** the latest of them */
      on: IsoDate;
    }
  | {
      kind: "due";
      billId: string;
      name: string;
      due: IsoDate;
      overdue: boolean;
      /** what it cost last time, else the usual amount */
      estimate: { cents: number; from: "last" | "usual" } | null;
    };

/**
 * Home's "Bills this period": bills paid since the period started (with the amount, summed
 * when paid more than once), then
 * bills due before the expected payday (with last time's amount, or the usual one),
 * earliest first.
 */
export function billsThisPeriod(input: {
  bills: readonly BillForCard[];
  /** bill payments, any order */
  payments: readonly BillPayment[];
  periodStart: IsoDate;
  payday: IsoDate;
  today: IsoDate;
}): BillRow[] {
  const newestFirst = [...input.payments].sort((a, b) =>
    b.occurredOn.localeCompare(a.occurredOn),
  );
  const paid: BillRow[] = [];
  const due: BillRow[] = [];
  for (const bill of input.bills) {
    const own = newestFirst.filter((payment) => payment.billId === bill.id);
    const last = own[0];
    const thisPeriod = own.filter(
      (payment) => payment.occurredOn >= input.periodStart,
    );
    const latest = thisPeriod[0];
    if (latest)
      paid.push({
        kind: "paid",
        billId: bill.id,
        name: bill.name,
        amountCents: thisPeriod.reduce((sum, p) => sum + p.amountCents, 0),
        payments: thisPeriod.length,
        on: latest.occurredOn,
      });
    if (bill.taskDue !== null && bill.taskDue < input.payday)
      due.push({
        kind: "due",
        billId: bill.id,
        name: bill.name,
        due: bill.taskDue,
        overdue: bill.taskDue < input.today,
        estimate: last
          ? { cents: last.amountCents, from: "last" }
          : bill.usualAmountCents !== null
            ? { cents: bill.usualAmountCents, from: "usual" }
            : null,
      });
  }
  paid.sort((a, b) =>
    a.kind === "paid" && b.kind === "paid" ? a.on.localeCompare(b.on) : 0,
  );
  due.sort((a, b) =>
    a.kind === "due" && b.kind === "due" ? a.due.localeCompare(b.due) : 0,
  );
  return [...paid, ...due];
}

/** "How much?" prefill: the last amount paid, else the usual one, else empty. */
export function billPrefillCents(
  lastPaidCents: number | null,
  usualAmountCents: number | null,
): number | null {
  return lastPaidCents ?? usualAmountCents;
}

/** "1st", "2nd", "3rd", "11th", "22nd", "31st" */
export function ordinalDay(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  const suffix = ["th", "st", "nd", "rd"][day % 10] ?? "th";
  return `${day}${day % 10 > 3 ? "th" : suffix}`;
}

export const BILL_REPEAT_LABELS: Record<BillRepeat, string> = {
  monthly: "Monthly",
  every_2_months: "Every 2 months",
  yearly: "Yearly",
};

/** "15th monthly", "1st every 2 months", "31st yearly" (24b, the Bills list). */
export function billScheduleLabel(dueDay: number, repeat: BillRepeat): string {
  return `${ordinalDay(dueDay)} ${BILL_REPEAT_LABELS[repeat].toLowerCase()}`;
}
