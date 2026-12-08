import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/calendar/back-link";
import { SwapChooser } from "@/components/calendar/swap-chooser";
import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { getRoutines } from "@/lib/planning/queries";
import { parseSwapOption, swapOptionKey } from "@/lib/planning/schema";
import {
  SWAP_PROBLEMS,
  buildSwapRows,
  lastPlannedDate,
  loadSwapContext,
} from "@/lib/planning/swap";
import { closestSwapMinutes } from "@/lib/planning/swap-rows";
import { planLabel, weekdayName } from "@/lib/planning/view-model";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Swap day · Health" };

export default async function SwapDayPage({
  params,
  searchParams,
}: PageProps<"/calendar/swap/[date]">) {
  const { date: param } = await params;
  const parsed = isoDateSchema.safeParse(param);
  if (!parsed.success) notFound();
  const date = parsed.data;

  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  if (date < today || date > lastPlannedDate(today)) {
    redirect(`/calendar?week=${date}`);
  }

  const supabase = await createClient();
  const [loaded, routines] = await Promise.all([
    loadSwapContext(supabase, date, today),
    getRoutines(supabase),
  ]);
  if (!loaded.ok) {
    if (loaded.problem === "no-plan") notFound();
    return (
      <SwapProblemScreen date={date} message={SWAP_PROBLEMS[loaded.problem]} />
    );
  }
  const { context } = loaded;
  const { week, day } = context;

  const query = await searchParams;
  const option = parseSwapOption(
    typeof query.option === "string" ? query.option : undefined,
  );
  const minutesParam = Number(query.minutes);
  const rows = buildSwapRows(
    context,
    routines.map((r) => ({ ...r, exerciseCount: r.exercises.length })),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-2">
        <BackLink
          href={`/calendar?week=${week.weekStart}`}
          label="Back to calendar"
        />
        <h1 className="font-display text-[30px] leading-none font-extrabold uppercase">
          Swap {weekdayName(date)}
        </h1>
      </header>
      <section aria-label="Planned" className="rounded-[18px] bg-surface p-4">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          PLANNED
        </p>
        <p className="text-base font-semibold text-muted-foreground line-through">
          {planLabel(day)}
          {day.type && day.minutes && day.routineName
            ? ` · ${day.minutes} min`
            : null}
        </p>
      </section>
      <SwapChooser
        date={date}
        rows={rows}
        initial={{
          option: option ? swapOptionKey(option) : null,
          minutes: closestSwapMinutes(
            Number.isInteger(minutesParam) && minutesParam > 0
              ? minutesParam
              : day.minutes,
          ),
        }}
      />
    </div>
  );
}

function SwapProblemScreen({
  date,
  message,
}: {
  date: string;
  message: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-2">
        <BackLink href={`/calendar?week=${date}`} label="Back to calendar" />
        <h1 className="font-display text-[30px] leading-none font-extrabold uppercase">
          Can&apos;t swap
        </h1>
      </header>
      <p role="alert" className="text-sm">
        {message}
      </p>
    </div>
  );
}
