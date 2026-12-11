import { describe, expect, it } from "vitest";

import {
  billFirstDue,
  billNextDue,
  billPrefillCents,
  billScheduleLabel,
  billsThisPeriod,
  ordinalDay,
  withDueDay,
} from "./bills";

describe("bill due days", () => {
  it("first due: this month's day if it hasn't passed, else next month's", () => {
    expect(billFirstDue(15, "2026-12-11")).toBe("2026-12-15");
    expect(billFirstDue(11, "2026-12-11")).toBe("2026-12-11");
    expect(billFirstDue(5, "2026-12-11")).toBe("2027-01-05");
  });

  it("the 31st is the month's last day in shorter months", () => {
    expect(billFirstDue(31, "2027-02-10")).toBe("2027-02-28");
    expect(billNextDue("2027-01-31", 31, "monthly")).toBe("2027-02-28");
    expect(billNextDue("2027-02-28", 31, "monthly")).toBe("2027-03-31");
    expect(billNextDue("2028-01-31", 31, "monthly")).toBe("2028-02-29");
  });

  it("monthly, every 2 months, yearly; across the year end", () => {
    expect(billNextDue("2026-12-15", 15, "monthly")).toBe("2027-01-15");
    expect(billNextDue("2026-12-15", 15, "every_2_months")).toBe("2027-02-15");
    expect(billNextDue("2026-11-15", 15, "every_2_months")).toBe("2027-01-15");
    expect(billNextDue("2026-12-15", 15, "yearly")).toBe("2027-12-15");
    expect(billNextDue("2028-02-29", 29, "yearly")).toBe("2029-02-28");
  });

  it("a task moved in Life keeps the bill's day for the next one", () => {
    // Paid on the 18th's task; the bill is due on the 15th.
    expect(billNextDue("2026-12-18", 15, "monthly")).toBe("2027-01-15");
  });
});

describe("bills this period (Home card)", () => {
  const base = {
    periodStart: "2026-12-05",
    payday: "2027-01-05",
    today: "2026-12-11",
  };

  it("paid ones with their amount, then due ones by date with an estimate", () => {
    const rows = billsThisPeriod({
      ...base,
      bills: [
        {
          id: "heat",
          name: "Heating",
          taskDue: "2026-12-20",
          usualAmountCents: 9000,
        },
        {
          id: "power",
          name: "Electricity",
          taskDue: "2027-01-15",
          usualAmountCents: null,
        },
        {
          id: "net",
          name: "Internet",
          taskDue: "2026-12-11",
          usualAmountCents: 2500,
        },
      ],
      payments: [
        { billId: "power", amountCents: 4800, occurredOn: "2026-12-06" },
        { billId: "heat", amountCents: 9500, occurredOn: "2026-11-20" },
      ],
    });
    expect(rows).toEqual([
      {
        kind: "paid",
        billId: "power",
        name: "Electricity",
        amountCents: 4800,
        payments: 1,
        on: "2026-12-06",
      },
      {
        kind: "due",
        billId: "net",
        name: "Internet",
        due: "2026-12-11",
        overdue: false,
        estimate: { cents: 2500, from: "usual" },
      },
      {
        kind: "due",
        billId: "heat",
        name: "Heating",
        due: "2026-12-20",
        overdue: false,
        estimate: { cents: 9500, from: "last" },
      },
    ]);
  });

  it("a bill paid twice this period: the sum, the count and the latest day", () => {
    const rows = billsThisPeriod({
      ...base,
      bills: [
        { id: "gym", name: "Gym", taskDue: null, usualAmountCents: 3000 },
      ],
      payments: [
        { billId: "gym", amountCents: 3000, occurredOn: "2026-12-06" },
        { billId: "gym", amountCents: 3200, occurredOn: "2026-12-10" },
        { billId: "gym", amountCents: 2900, occurredOn: "2026-11-06" },
      ],
    });
    expect(rows).toEqual([
      {
        kind: "paid",
        billId: "gym",
        name: "Gym",
        amountCents: 6200,
        payments: 2,
        on: "2026-12-10",
      },
    ]);
  });

  it("overdue, no estimate, no task, due after payday", () => {
    const rows = billsThisPeriod({
      ...base,
      bills: [
        {
          id: "a",
          name: "Water",
          taskDue: "2026-12-08",
          usualAmountCents: null,
        },
        { id: "b", name: "Gym", taskDue: null, usualAmountCents: 3000 },
        {
          id: "c",
          name: "Car tax",
          taskDue: "2027-03-01",
          usualAmountCents: 20000,
        },
      ],
      payments: [],
    });
    expect(rows).toEqual([
      {
        kind: "due",
        billId: "a",
        name: "Water",
        due: "2026-12-08",
        overdue: true,
        estimate: null,
      },
    ]);
  });

  it("no bills: nothing", () => {
    expect(billsThisPeriod({ ...base, bills: [], payments: [] })).toEqual([]);
  });
});

describe("How much? prefill", () => {
  it("last amount, else usual, else empty", () => {
    expect(billPrefillCents(4800, 5000)).toBe(4800);
    expect(billPrefillCents(null, 5000)).toBe(5000);
    expect(billPrefillCents(null, null)).toBeNull();
  });
});

describe("bill labels", () => {
  it("ordinal days", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinalDay)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "31st",
    ]);
  });

  it("day and repeat", () => {
    expect(billScheduleLabel(15, "monthly")).toBe("15th monthly");
    expect(billScheduleLabel(1, "every_2_months")).toBe("1st every 2 months");
    expect(billScheduleLabel(31, "yearly")).toBe("31st yearly");
  });
});

describe("withDueDay", () => {
  it("keeps the month, clamps to its length", () => {
    expect(withDueDay("2027-03-20", 5)).toBe("2027-03-05");
    expect(withDueDay("2027-02-10", 31)).toBe("2027-02-28");
    expect(withDueDay("2026-12-01", 31)).toBe("2026-12-31");
  });
});
