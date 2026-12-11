import type { Metadata } from "next";

import { ProgramPicker } from "@/components/calendar/program-picker";
import { TargetsForm } from "@/components/calendar/targets-form";
import { TemplateForm } from "@/components/calendar/template-form";
import { BackLink } from "@/components/calendar/back-link";
import { Column, Columns } from "@/components/layout/columns";
import { requireAppUser } from "@/lib/auth/session";
import { getLibrary } from "@/lib/follow-along/queries";
import { ensureProgram } from "@/lib/planning/ensure";
import {
  getPrograms,
  getRoutines,
  getTargets,
  getTemplate,
} from "@/lib/planning/queries";
import { uuidSchema } from "@/lib/planning/schema";
import { videoMinutes } from "@/lib/rules/follow-along/library";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plan template · Health" };

export default async function TemplatePage({
  searchParams,
}: PageProps<"/calendar/template">) {
  await requireAppUser();
  const supabase = await createClient();
  const activeId = await ensureProgram(supabase);
  const programs = await getPrograms(supabase);

  const { program } = await searchParams;
  const requested = uuidSchema.safeParse(program);
  const selected =
    programs.find((p) => requested.success && p.id === requested.data) ??
    programs.find((p) => p.id === activeId)!;

  const [targets, template, routines, videos] = await Promise.all([
    getTargets(supabase, selected.id),
    getTemplate(supabase, selected.id),
    getRoutines(supabase),
    getLibrary(supabase),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-2">
        <BackLink href="/calendar" label="Back to calendar" />
        <h1 className="font-display text-[30px] leading-none font-extrabold">
          PLAN TEMPLATE
        </h1>
      </header>
      <Columns className="lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Column>
          <ProgramPicker
            // A new program opens on its own page: start with the sheet closed.
            key={selected.id}
            programs={programs.map((p) => ({
              id: p.id,
              name: p.name,
              isActive: p.is_active,
            }))}
            selected={{
              id: selected.id,
              name: selected.name,
              isActive: selected.is_active,
            }}
          />
          <TargetsForm
            key={`targets-${selected.id}`}
            programId={selected.id}
            initial={{
              strength: targets.strength,
              conditioning: targets.conditioning,
              mobility: targets.mobility,
              load: targets.load,
              ...targets.families,
            }}
          />
        </Column>
        <Column>
          <TemplateForm
            key={`template-${selected.id}`}
            programId={selected.id}
            isActive={selected.is_active}
            activeName={programs.find((p) => p.is_active)?.name ?? null}
            routines={routines.map((r) => ({
              id: r.id,
              name: r.name,
              type: r.type,
            }))}
            videos={videos.map((v) => ({
              id: v.id,
              title: v.title,
              minutes: videoMinutes(v.seconds),
            }))}
            initial={[1, 2, 3, 4, 5, 6, 7].map((weekday) => {
              const day = template.find((d) => d.weekday === weekday);
              return {
                weekday,
                type: day?.type ?? null,
                title: day?.title ?? "",
                routineId: day?.routineId ?? null,
                // A video removed since: the day falls back to "pick one when I start".
                videoId: videos.some((v) => v.id === day?.videoId)
                  ? (day?.videoId ?? null)
                  : null,
                minutes: day?.minutes ?? null,
                note: day?.note ?? "",
              };
            })}
          />
        </Column>
      </Columns>
    </div>
  );
}
