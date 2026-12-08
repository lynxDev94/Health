import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { BackLink } from "@/components/calendar/back-link";
import { NewRoutineForm } from "@/components/routines/new-routine-form";
import { requireAppUser } from "@/lib/auth/session";
import { FAMILY_LABELS } from "@/lib/planning/constants";
import { getRoutines } from "@/lib/planning/queries";
import { createClient } from "@/lib/supabase/server";
import { SESSION_LABELS } from "@/lib/workouts/constants";

export const metadata: Metadata = { title: "Routines · Health" };

export default async function RoutinesPage() {
  await requireAppUser();
  const routines = await getRoutines(await createClient());
  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-2">
        <BackLink href="/train" label="Back to train" />
        <h1 className="font-display text-[30px] leading-none font-extrabold">
          ROUTINES
        </h1>
      </header>
      {routines.length > 0 ? (
        <ul className="rounded-[18px] bg-surface px-3.5 md:grid md:grid-cols-2 md:gap-3 md:bg-transparent md:px-0 lg:grid-cols-3">
          {routines.map((r) => (
            <li
              key={r.id}
              className="border-b border-border last:border-b-0 md:rounded-[18px] md:border-b-0 md:bg-surface"
            >
              <Link
                href={`/train/routines/${r.id}`}
                className="flex min-h-14 items-center gap-3 py-2.5 md:rounded-[18px] md:px-3.5 md:hover:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {r.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[
                      SESSION_LABELS[r.type],
                      `${r.exercises.length} exercise${r.exercises.length === 1 ? "" : "s"}`,
                      r.families.map((f) => FAMILY_LABELS[f]).join(" + ") ||
                        null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[18px] bg-surface p-4 text-sm text-foreground-soft">
          A routine is a saved list of exercises with sets, reps and rest. Plan
          it on a weekday, and starting it pre-fills your target weights.
        </p>
      )}
      <NewRoutineForm />
    </div>
  );
}
