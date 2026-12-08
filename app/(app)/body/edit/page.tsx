import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ScreenHeader } from "@/components/food/close-link";
import { requireAppUser } from "@/lib/auth/session";
import { formatNumber } from "@/lib/format-number";
import {
  ACTIVITY_LABELS,
  DIRECTION_LABELS,
  EQUIPMENT_LABELS,
  WEEKDAY_NAMES,
} from "@/lib/profile/options";
import { getGoalProfile } from "@/lib/profile/queries";

export const metadata: Metadata = { title: "Edit goals · Health" };

export default async function EditBodyPage() {
  const user = await requireAppUser();
  const p = await getGoalProfile(user.id);
  const rows = [
    {
      href: "/body/edit/about",
      title: "About you",
      detail: [
        p.heightCm ? `${p.heightCm} cm` : null,
        p.activityLevel ? ACTIVITY_LABELS[p.activityLevel] : null,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      href: "/body/edit/goal",
      title: "Goal",
      detail: [
        p.goalDirection ? DIRECTION_LABELS[p.goalDirection] : null,
        p.goalWeightKg ? `${p.goalWeightKg} kg` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      href: "/body/edit/training",
      title: "Training setup",
      detail: [
        p.trainingDays ? `${p.trainingDays} days` : null,
        p.equipment.map((e) => EQUIPMENT_LABELS[e].toLowerCase()).join(", ") ||
          null,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      href: "/body/edit/targets",
      title: "Target settings",
      detail: `${p.goalDirection === "lose" ? `−${formatNumber(p.deficitKcal)} kcal · ` : ""}weigh in ${WEEKDAY_NAMES[p.weighInWeekday - 1] ?? "Monday"}`,
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <ScreenHeader title="Edit goals" href="/body" />
      <ul className="rounded-[18px] bg-surface px-3.5 py-0.5 md:max-w-2xl">
        {rows.map((row) => (
          <li key={row.href} className="border-b border-border last:border-b-0">
            <Link href={row.href} className="flex min-h-13 items-center gap-3">
              <span className="flex-1 text-[15px]">{row.title}</span>
              <span className="truncate text-[13px] text-muted-foreground">
                {row.detail}
              </span>
              <ChevronRight
                size={16}
                aria-hidden="true"
                className="shrink-0 text-border-strong"
              />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground md:max-w-2xl">
        Targets are recalculated from your profile and latest weigh-in whenever
        either changes.
      </p>
    </div>
  );
}
