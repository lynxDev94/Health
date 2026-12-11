import type { Metadata } from "next";
import { z } from "zod";

import { BillForm } from "@/components/money/bill-form";
import { FlowHeader, MoneyColumn } from "@/components/money/money-header";
import { requireAppUser } from "@/lib/auth/session";
import { getMoneyCategories } from "@/lib/money/queries";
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
  const dueDay = task?.due_date ? Number(task.due_date.slice(8, 10)) : 1;

  return (
    <MoneyColumn>
      <FlowHeader
        title="New bill"
        closeHref={task ? "/life" : "/money/bills"}
      />
      <BillForm
        taskId={task?.id ?? null}
        categories={categories}
        initial={{
          name,
          categoryId: null,
          dueDay,
          repeat: "monthly",
          amountVaries: true,
          usualAmount: "",
        }}
        doneHref={task ? null : "/money/bills"}
      />
    </MoneyColumn>
  );
}
