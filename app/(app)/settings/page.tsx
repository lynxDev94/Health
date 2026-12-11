import type { Metadata } from "next";
import { Suspense } from "react";

import {
  SettingsCard,
  SettingsGroup,
  SettingsLink,
} from "@/components/settings/settings-list";
import { CoachAccessSetting } from "@/components/money/coach-access-setting";
import { ThemeSettings } from "@/components/settings/theme-settings";
import { DayStartSetting } from "@/components/settings/day-start-setting";
import { TimeZoneSetting } from "@/components/settings/time-zone-setting";
import { Button } from "@/components/ui/button";
import { type AppUser, requireAppUser } from "@/lib/auth/session";
import { timeZoneOptions } from "@/lib/dates/time-zone";
import { userToday } from "@/lib/dates/user-today";
import { formatNumber } from "@/lib/format-number";
import {
  DIRECTION_LABELS,
  EQUIPMENT_LABELS,
  QUALITY_LABELS,
} from "@/lib/profile/options";
import { getMoneySettings } from "@/lib/money/queries";
import { getUserTargets } from "@/lib/profile/targets";
import { userInitial } from "@/lib/profile/user-initial";

export const metadata: Metadata = { title: "Settings · Health" };

export default async function SettingsPage() {
  const user = await requireAppUser();

  return (
    <ThemeSettings
      accent={user.accent}
      colorMode={user.colorMode}
      before={
        <>
          <AccountHeader user={user} />
          <SettingsGroup id="goals-title" title="GOALS & TARGETS">
            <Suspense fallback={<GoalLinks />}>
              <GoalLinksWithSummaries user={user} />
            </Suspense>
          </SettingsGroup>
        </>
      }
      after={
        <>
          <SettingsGroup id="life-title" title="LIFE">
            <SettingsCard>
              <SettingsLink
                href="/settings/capture"
                label="iPhone capture"
                summary="Add to the inbox with Siri"
              />
            </SettingsCard>
          </SettingsGroup>
          <SettingsGroup id="time-title" title="TIME">
            <SettingsCard>
              <TimeZoneSetting
                timeZone={user.timezone}
                options={timeZoneOptions()}
              />
              <DayStartSetting hour={user.dayStartHour} />
            </SettingsCard>
          </SettingsGroup>
          <Suspense fallback={null}>
            <MoneySettingsGroup userId={user.id} />
          </Suspense>
          {/* POST only (see app/auth/signout/route.ts). */}
          <form
            action="/auth/signout"
            method="post"
            className="mt-4 border-t border-border pt-8"
          >
            <Button
              type="submit"
              variant="outline"
              size="md"
              className="w-full border-destructive font-semibold text-destructive"
            >
              Log out
            </Button>
          </form>
        </>
      }
    />
  );
}

/** Money's settings, once Money is set up. */
async function MoneySettingsGroup({ userId }: { userId: string }) {
  const settings = await getMoneySettings(userId);
  if (!settings) return null;
  return (
    <SettingsGroup id="money-title" title="MONEY">
      <SettingsCard>
        <CoachAccessSetting on={settings.coachAccess} />
      </SettingsCard>
    </SettingsGroup>
  );
}

const memberSince = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));

function AccountHeader({ user }: { user: AppUser }) {
  const name = user.displayName?.trim() || "You";
  const details = [
    user.email ? `Google account · ${user.email}` : "Google account",
    user.memberSince ? `member since ${memberSince(user.memberSince)}` : null,
  ].filter(Boolean);
  return (
    <header className="flex items-center gap-3.5">
      <span
        aria-hidden="true"
        className="flex size-14 shrink-0 items-center justify-center rounded-full bg-inverse text-[22px] font-extrabold text-inverse-foreground"
      >
        {userInitial(user.displayName)}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-display text-[30px] leading-none font-extrabold uppercase">
          {name}
        </h1>
        {details.map((line) => (
          <p key={line} className="truncate text-[13px] text-muted-foreground">
            {line}
          </p>
        ))}
      </div>
    </header>
  );
}

type Summaries = { body?: string; targets?: string; training?: string };

/** The links, first without summaries (fallback), then with them once loaded. */
function GoalLinks({ summaries = {} }: { summaries?: Summaries }) {
  return (
    <SettingsCard>
      <SettingsLink
        href="/body"
        label="Body & goals"
        summary={summaries.body}
      />
      <SettingsLink
        href="/body#goals-title"
        label="Daily targets"
        summary={summaries.targets}
      />
      <SettingsLink
        href="/onboarding/training"
        label="Training setup"
        summary={summaries.training}
        prefetch={false}
      />
      <SettingsLink
        href="/onboarding/about"
        label="Redo onboarding"
        summary="Your answers stay filled in"
        prefetch={false}
      />
    </SettingsCard>
  );
}

async function GoalLinksWithSummaries({ user }: { user: AppUser }) {
  const { profile, targets, latestWeightKg } = await getUserTargets(
    user.id,
    userToday(user),
  );
  const goal =
    profile.qualities.length > 0
      ? profile.qualities.map((q) => QUALITY_LABELS[q].toLowerCase()).join(", ")
      : profile.goalDirection
        ? DIRECTION_LABELS[profile.goalDirection]
        : null;
  const equipment = profile.equipment
    .map((e) => EQUIPMENT_LABELS[e].toLowerCase())
    .join(", ");

  return (
    <GoalLinks
      summaries={{
        body:
          [latestWeightKg === null ? null : `${latestWeightKg} kg`, goal]
            .filter(Boolean)
            .join(" · ") || undefined,
        targets: targets
          ? `${formatNumber(targets.kcal)} kcal · ${targets.proteinG} g`
          : undefined,
        training: profile.trainingDays
          ? [`${profile.trainingDays} days`, equipment]
              .filter(Boolean)
              .join(" · ")
          : undefined,
      }}
    />
  );
}
