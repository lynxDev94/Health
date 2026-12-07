import type { Metadata } from "next";

import { HabitForm } from "@/components/habits/habit-form";

import { createHabit } from "../actions";

export const metadata: Metadata = { title: "New habit · Health" };

export default function NewHabitPage() {
  return <HabitForm action={createHabit} />;
}
