import "server-only";

import { z } from "zod";

import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import {
  type BillPayment,
  type BillRepeat,
  billPrefillCents,
} from "@/lib/rules/money/bills";
import { createClient } from "@/lib/supabase/server";

export type MoneyBill = {
  id: string;
  name: string;
  categoryId: string;
  dueDay: number;
  /** the cycle the open task is for */
  nextDue: IsoDate;
  repeat: BillRepeat;
  amountVaries: boolean;
  usualAmountCents: number | null;
  lifeTaskId: string | null;
  /** the open task's due day; null without a task */
  taskDue: IsoDate | null;
};

/** What "How much?" needs to pay a bill's task. */
export type BillPrompt = {
  billId: string;
  name: string;
  prefillCents: number | null;
  /** the cycle being paid (the bill's next due day) */
  due: IsoDate;
  /** the user's today, for the day chips */
  today: IsoDate;
};

const billRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  category_id: z.string(),
  due_day: z.number().int(),
  next_due: z.string(),
  repeat: z.enum(["monthly", "every_2_months", "yearly"]),
  amount_varies: z.boolean(),
  usual_amount_cents: z.number().int().nullable(),
  life_task_id: z.string().nullable(),
});

const BILL_COLUMNS =
  "id, name, category_id, due_day, next_due, repeat, amount_varies, usual_amount_cents, life_task_id";

/** The user's live bills by name, with their open task's due day. */
export async function getMoneyBills(userId: string): Promise<MoneyBill[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_bills")
    .select(BILL_COLUMNS)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("name");
  if (error) throw new Error("Could not load bills.");
  const rows = z.array(billRowSchema).parse(data);
  const taskIds = rows.flatMap((row) =>
    row.life_task_id ? [row.life_task_id] : [],
  );
  const due = new Map<string, IsoDate | null>();
  if (taskIds.length > 0) {
    const { data: tasks, error: taskError } = await supabase
      .from("life_tasks")
      .select("id, due_date")
      .eq("user_id", userId)
      .in("id", taskIds)
      .is("completed_at", null)
      .is("deleted_at", null);
    if (taskError) throw new Error("Could not load bill tasks.");
    for (const task of tasks) due.set(task.id, task.due_date);
  }
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    dueDay: row.due_day,
    nextDue: row.next_due,
    repeat: row.repeat,
    amountVaries: row.amount_varies,
    usualAmountCents: row.usual_amount_cents,
    lifeTaskId:
      row.life_task_id && due.has(row.life_task_id) ? row.life_task_id : null,
    taskDue: row.life_task_id ? (due.get(row.life_task_id) ?? null) : null,
  }));
}

export async function getMoneyBill(
  userId: string,
  billId: string,
): Promise<MoneyBill | null> {
  const bills = await getMoneyBills(userId);
  return bills.find((bill) => bill.id === billId) ?? null;
}

/** Bill payments of roughly the last year, newest first (a bill can be paid twice in a month). */
export async function getBillPayments(
  userId: string,
  today: IsoDate,
): Promise<BillPayment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_transactions")
    .select("bill_id, amount_cents, occurred_on")
    .eq("user_id", userId)
    .not("bill_id", "is", null)
    .is("deleted_at", null)
    .gte("occurred_on", addDays(today, -400))
    .order("occurred_on", { ascending: false });
  if (error) throw new Error("Could not load bill payments.");
  return data.flatMap((row) =>
    row.bill_id
      ? [
          {
            billId: row.bill_id,
            amountCents: row.amount_cents,
            occurredOn: row.occurred_on,
          },
        ]
      : [],
  );
}

/** The bill a Life task pays, with "How much?"'s prefill; null for a plain task. */
export async function getBillPromptForTask(
  userId: string,
  taskId: string,
  today: IsoDate,
): Promise<BillPrompt | null> {
  const supabase = await createClient();
  const { data: bill, error } = await supabase
    .from("money_bills")
    .select("id, name, usual_amount_cents, next_due")
    .eq("user_id", userId)
    .eq("life_task_id", taskId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error || !bill) return null;
  const { data: last } = await supabase
    .from("money_transactions")
    .select("amount_cents")
    .eq("user_id", userId)
    .eq("bill_id", bill.id)
    .is("deleted_at", null)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return {
    billId: bill.id,
    name: bill.name,
    due: bill.next_due,
    prefillCents: billPrefillCents(
      last?.amount_cents ?? null,
      bill.usual_amount_cents,
    ),
    today,
  };
}

/** A bill's name, deleted bills included (a payment can outlive its bill). */
export async function getBillName(
  userId: string,
  billId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("money_bills")
    .select("name")
    .eq("user_id", userId)
    .eq("id", billId)
    .maybeSingle();
  if (error) throw new Error("Could not load the bill.");
  return data?.name ?? null;
}
