import type { Metadata } from "next";
import { z } from "zod";

import { BillForm } from "@/components/money/bill-form";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getMoneyCategories } from "@/lib/money/queries";
import { billFirstDue } from "@/lib/rules/money/bills";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New bill · Money" };

/** An open task of the user's, to turn into a bill's task (Life's "This is a bill"). */
async function openTask(userId: string, taskId: string | undefined) {
  if (!z.uuid().safeParse(taskId).success || !taskId) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("life_tasks")
    .select("id, title, due_date")
    .eq("id", taskId)
    .eq("user_id", userId)
    .is("completed_at", null)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

/** New bill (24b); `?task=` comes from a Life task's "This is a bill". */
export default async function NewBillPage({
  searchParams,
}: PageProps<"/money/bills/new">) {
  const { task: taskParam } = await searchParams;
  const user = await requireAppUser();
  const [categories, task] = await Promise.all([
    getMoneyCategories(user.id),
    openTask(user.id, typeof taskParam === "string" ? taskParam : undefined),
  ]);
  const name = task ? task.title.replace(/^pay\s+/i, "").slice(0, 60) : "";
  // A task keeps its own due day (an overdue one too); else the 1st coming up.
  const nextDue = task?.due_date ?? billFirstDue(1, userToday(user));
  const dueDay = Number(nextDue.slice(8, 10));

  return (
    <MoneyColumn>
      <FlowHeader
        title="New bill"
        closeHref={task ? "/life" : "/money/bills"}
      />
      <BillForm
        taskId={task?.id ?? null}
        categories={categories}
        today={userToday(user)}
        initial={{
          name,
          categoryId: null,
          dueDay,
          nextDue,
          repeat: "monthly",
          amountVaries: true,
          usualAmount: "",
        }}
        doneHref={task ? null : "/money/bills"}
      />
    </MoneyColumn>
  );
}
