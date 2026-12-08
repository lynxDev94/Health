import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/calendar/back-link";
import { RoutineEditor } from "@/components/routines/routine-editor";
import { requireAppUser } from "@/lib/auth/session";
import { getRoutine } from "@/lib/planning/queries";
import { uuidSchema } from "@/lib/planning/schema";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Routine · Health" };

export default async function RoutinePage({
  params,
}: PageProps<"/train/routines/[id]">) {
  const { id } = await params;
  const routineId = uuidSchema.safeParse(id);
  if (!routineId.success) notFound();
  await requireAppUser();
  const routine = await getRoutine(await createClient(), routineId.data);
  if (!routine) notFound();

  return (
    <div className="flex flex-col gap-3.5">
      <header className="flex items-center gap-2">
        <BackLink href="/train/routines" label="Back to routines" />
        <h1 className="truncate font-display text-[30px] leading-none font-extrabold uppercase">
          {routine.name}
        </h1>
      </header>
      <RoutineEditor
        // Remount after reorders and removals so row inputs show the saved values.
        key={routine.exercises.map((e) => `${e.id}:${e.position}`).join(",")}
        routine={{
          id: routine.id,
          name: routine.name,
          type: routine.type,
          exercises: routine.exercises.map((e) => ({
            id: e.id,
            name: e.name,
            targetSets: e.targetSets,
            targetReps: e.targetReps,
            restSeconds: e.restSeconds,
          })),
        }}
      />
    </div>
  );
}
