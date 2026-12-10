import type { Metadata } from "next";

import { ScreenHeader } from "@/components/food/close-link";
import { ScanFlow } from "@/components/food/scan-flow";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { resolveLogDate } from "@/lib/food/dates";
import { defaultMealType, hourInZone } from "@/lib/food/meal-type";
import { getDayTotals } from "@/lib/food/queries";
import { mealTypeSchema } from "@/lib/food/schema";
import { SCAN_KINDS, type ScanKind } from "@/lib/food/scan/schema";
import { getUserTargets } from "@/lib/profile/targets";

export const metadata: Metadata = { title: "Scan your meal · Health" };

const TITLES: Record<ScanKind, string> = {
  photo: "Scan meal",
  label: "Scan label",
  text: "Describe it",
};

export default async function ScanPage({
  searchParams,
}: PageProps<"/food/new/scan">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const params = await searchParams;
  const date = resolveLogDate(params.date, today);
  const requestedMeal = mealTypeSchema.safeParse(params.meal);
  const mealType = requestedMeal.success
    ? requestedMeal.data
    : defaultMealType(hourInZone(user.timezone), user.dayStartHour);
  const kind: ScanKind = SCAN_KINDS.find((k) => k === params.kind) ?? "photo";
  const resume = params.resume === "1";

  const [{ targets }, eaten] = await Promise.all([
    getUserTargets(user.id, today),
    getDayTotals(user.id, date),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader
        title={TITLES[kind]}
        href={`/food/new?date=${date}&meal=${mealType}`}
      />
      <ScanFlow
        key={`${kind}-${resume}`}
        userId={user.id}
        kind={kind}
        resume={resume}
        date={date}
        mealType={mealType}
        kcalLeft={targets ? targets.kcal - eaten.kcal : null}
        proteinLeft={targets ? targets.proteinG - eaten.protein : null}
      />
    </div>
  );
}
