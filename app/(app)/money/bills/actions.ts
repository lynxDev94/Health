"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import {
  type BillPrompt,
  getBillPromptForTask,
} from "@/lib/money/bill-queries";
import {
  billPaymentSchema,
  billSchema,
  billUndoSchema,
} from "@/lib/money/schemas";
import { billFirstDue } from "@/lib/rules/money/bills";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const INVALID = "Invalid request.";
const NO_DATA_FOUND = "P0002";
const UNIQUE_VIOLATION = "23505";
const INVALID_PARAMETER = "22023";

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

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("money_save_bill", {
    p_bill_id: ids.data.billId,
    p_task_id: ids.data.taskId,
    p_name: bill.name,
    p_category_id: bill.categoryId,
    p_due_day: bill.dueDay,
    p_repeat: bill.repeat,
    p_amount_varies: bill.amountVaries,
    p_usual_amount_cents: bill.usualAmount,
    p_first_due: billFirstDue(bill.dueDay, userToday(user)),
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "That bill, task or category was deleted." };
  if (error?.code === UNIQUE_VIOLATION)
    return { ok: false, error: "That task already pays a bill." };
  if (error?.code === INVALID_PARAMETER)
    return { ok: false, error: "You can keep up to 50 bills." };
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
    .rpc("money_pay_bill", {
      p_bill_id: parsed.data.billId,
      p_amount_cents: parsed.data.amount,
      p_paid_on: parsed.data.paidOn,
    })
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
    },
  };
}

/** Undo a payment: removes the expense and the next task, reopens the paid task. */
export async function unpayBill(paid: PaidBill): Promise<BillActionResult> {
  await requireAppUser();
  const parsed = billUndoSchema.safeParse(paid);
  if (!parsed.success) return { ok: false, error: INVALID };
  const supabase = await createClient();
  const { error } = await supabase.rpc("money_unpay_bill", {
    p_bill_id: parsed.data.billId,
    p_expense_id: parsed.data.expenseId,
    p_paid_task_id: parsed.data.paidTaskId,
    p_next_task_id: parsed.data.nextTaskId,
  });
  if (error?.code === NO_DATA_FOUND)
    return { ok: false, error: "The next bill task changed since." };
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshBills();
  return { ok: true };
}

/** The bill a Life task pays (task sheet, Home card); null for a plain task. */
export async function billForTask(taskId: string): Promise<BillPrompt | null> {
  const user = await requireAppUser();
  const id = z.uuid().safeParse(taskId);
  if (!id.success) return null;
  return getBillPromptForTask(user.id, id.data, userToday(user));
}
