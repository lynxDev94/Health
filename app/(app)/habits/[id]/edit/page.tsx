import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArchiveHabitButton } from "@/components/habits/archive-habit-button";
import { HabitForm } from "@/components/habits/habit-form";
import { requireAppUser } from "@/lib/auth/session";
import { getHabit } from "@/lib/habits/queries";
import { habitIdSchema } from "@/lib/habits/schema";

import { updateHabit } from "../../actions";

export const metadata: Metadata = { title: "Edit habit · Health" };

export default async function EditHabitPage({
  params,
}: PageProps<"/habits/[id]/edit">) {
  const { id } = await params;
  const habitId = habitIdSchema.safeParse(id);
  if (!habitId.success) notFound();

  const user = await requireAppUser();
  const habit = await getHabit(user.id, habitId.data);
  if (!habit) notFound();

  return (
    <HabitForm action={updateHabit.bind(null, habit.id)} habit={habit}>
      <ArchiveHabitButton habitId={habit.id} />
    </HabitForm>
  );
}
