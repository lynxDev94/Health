"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import {
  billPaymentSchema,
  billSchema,
  billUndoSchema,
} from "@/lib/money/schemas";
import { rpcArgs } from "@/lib/supabase/rpc-args";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const NO_DATA_FOUND = "P0002";
const UNIQUE_VIOLATION = "23505";
const INVALID_PARAMETER = "22023";
/** money_save_bill: up to 50 live bills. */
const TOO_MANY_BILLS = "MB003";
/** How far back a bill's next due day may be (an overdue bill turned into a bill). */
const NEXT_DUE_PAST_DAYS = 60;
const NEXT_DUE_AHEAD_DAYS = 400;

/** A bill shows in Money (Home, History, Bills) and its task in Life and Today. */
function refreshBills() {
  revalidatePath("/money", "layout");
  revalidatePath("/life", "layout");
  revalidatePath("/today");
  refresh();
}

export type SaveBillResult =
  { ok: true; billId: string } | { ok: false; error: string; field?: string };

/**
 * New or edited bill (24b). A new bill gets the Life task "Pay <name>" due on the
 * next due day, or turns `taskId` (the task sheet's "This is a bill") into it.
 */
export async function saveBill(input: {
  billId: string | null;
  taskId: string | null;
  name: string;
  categoryId: string;
  dueDay: number;
  nextDue: string;
  repeat: string;
  amountVaries: boolean;
  usualAmount: string;
}): Promise<SaveBillResult> {
  const user = await requireAppUser();
  const ids = z
    .object({ billId: z.uuid().nullable(), taskId: z.uuid().nullable() })
    .safeParse({ billId: input.billId, taskId: input.taskId });
  if (!ids.success) return { ok: false, error: INVALID };
  const parsed = billSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? "Check the fields.",
      field: String(issue?.path[0] ?? ""),
    };
  }
  const bill = parsed.data;
  const today = userToday(user);
  // An edit may keep an older cycle (a bill left unpaid); a new one can't start there.
  if (
    (ids.data.billId === null &&
      bill.nextDue < addDays(today, -NEXT_DUE_PAST_DAYS)) ||
    bill.nextDue > addDays(today, NEXT_DUE_AHEAD_DAYS)
  )
    return {
      ok: false,
      error: "Pick a day from the last two months to a year ahead.",
      field: "nextDue",
    };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "money_save_bill",
    rpcArgs<
      "money_save_bill",
      "p_bill_id" | "p_task_id" | "p_usual_amount_cents"
    >({
      p_bill_id: ids.data.billId,
      p_task_id: ids.data.taskId,
      p_name: bill.name,
      p_category_id: bill.categoryId,
      p_due_day: bill.dueDay,
      p_repeat: bill.repeat,
      p_amount_varies: bill.amountVaries,
      p_usual_amount_cents: bill.usualAmount,
      p_next_due: bill.nextDue,
    }),
  );
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "That bill, task or category was deleted." };
  if (error?.code === UNIQUE_VIOLATION)
    return { ok: false, error: "That task already pays a bill." };
  if (error?.code === TOO_MANY_BILLS)
    return { ok: false, error: "You can keep up to 50 bills." };
  if (error?.code === INVALID_PARAMETER)
    return {
      ok: false,
      error: "Pick a day from the last two months to a year ahead.",
      field: "nextDue",
    };
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refreshBills();
  return { ok: true, billId: data };
}

export type BillActionResult = { ok: true } | { ok: false; error: string };

/** Delete a bill; its open Life task too, or it stays as a plain task. */
export async function deleteBill(
  billId: string,
  deleteTask: boolean,
): Promise<BillActionResult> {
  await requireAppUser();
  const parsed = z
    .object({ billId: z.uuid(), deleteTask: z.boolean() })
    .safeParse({ billId, deleteTask });
  if (!parsed.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc("money_delete_bill", {
    p_bill_id: parsed.data.billId,
    p_delete_task: parsed.data.deleteTask,
  });
  if (error && error.code !== NO_DATA_FOUND)
    return { ok: false, error: SAVE_FAILED };
  refreshBills();
  return { ok: true };
}

export type PaidBill = z.infer<typeof billUndoSchema>;

export type PayBillResult =
  { ok: true; paid: PaidBill } | { ok: false; error: string };

/**
 * "How much?": log the expense (or skip it with `amount` null), tick the bill's task
 * and schedule the next one. Returns what Undo needs.
 */
export async function payBill(input: {
  billId: string;
  due: string;
  amount: string | null;
  paidOn: string;
}): Promise<PayBillResult> {
  const user = await requireAppUser();
  const parsed = billPaymentSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the amount.",
    };
  if (parsed.data.paidOn > userToday(user))
    return { ok: false, error: "Pick today or an earlier day." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc(
      "money_pay_bill",
      rpcArgs<"money_pay_bill", "p_amount_cents">({
        p_bill_id: parsed.data.billId,
        p_due: parsed.data.due,
        p_amount_cents: parsed.data.amount,
        p_paid_on: parsed.data.paidOn,
      }),
    )
    .single();
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "That bill was paid or deleted." };
  if (error || !data) return { ok: false, error: SAVE_FAILED };
  refreshBills();
  return {
    ok: true,
    paid: {
      billId: parsed.data.billId,
      expenseId: data.expense_id,
      paidTaskId: data.paid_task_id,
      nextTaskId: data.next_task_id,
      paidDue: data.paid_due,
    },
  };
}

/** Undo a payment: removes the expense and the next task, reopens the paid task. */
export async function unpayBill(paid: PaidBill): Promise<BillActionResult> {
  await requireAppUser();
  const parsed = billUndoSchema.safeParse(paid);
  if (!parsed.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc(
    "money_unpay_bill",
    rpcArgs<"money_unpay_bill", "p_expense_id">({
      p_bill_id: parsed.data.billId,
      p_expense_id: parsed.data.expenseId,
      p_paid_task_id: parsed.data.paidTaskId,
      p_next_task_id: parsed.data.nextTaskId,
      p_paid_due: parsed.data.paidDue,
    }),
  );
  if (error?.code === NO_DATA_FOUND)
    return {
      ok: false,
      error: "Too late to undo: the bill changed since. Fix it in History.",
    };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshBills();
  return { ok: true };
}
