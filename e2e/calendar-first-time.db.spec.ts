import { type Page, expect, test } from "@playwright/test";

import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";

import { resetPlanUser } from "./db-cleanup";
import { PLAN_AUTH_STATE_PATH } from "./test-user";
import { visible } from "./visible";

// The seeded first-time planning user (UTC, onboarded, no program yet), not the main
// e2e user. Each test resets them, so a CI retry starts clean.
test.use({ storageState: PLAN_AUTH_STATE_PATH });
test.describe.configure({ mode: "serial" });

const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

type Plan = Partial<Record<(typeof WEEKDAY_NAMES)[number], [string, number]>>;

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Sets the template form's days (type label and minutes); every other day is Rest. */
async function fillTemplate(page: Page, plan: Plan) {
  for (const name of WEEKDAY_NAMES) {
    const day = plan[name];
    await page
      .getByRole("combobox", { name: `${name} type` })
      .selectOption(day ? { label: day[0] } : { value: "" });
    if (day)
      await page
        .getByRole("spinbutton", { name: `${name} minutes` })
        .fill(String(day[1]));
  }
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
}

/** Each day of the week on screen from today on shows the plan's session, or Rest. */
async function expectWeek(page: Page, weekStart: string, plan: Plan) {
  const today = todayUtc();
  const rows = visible(
    page.getByRole("list", { name: "Days" }).locator(":scope > li"),
  );
  await expect(rows).toHaveCount(7);
  for (const [index, name] of WEEKDAY_NAMES.entries()) {
    if (addDays(weekStart, index) < today) continue;
    const day = plan[name];
    await expect(rows.nth(index), `${weekStart} ${name}`).toContainText(
      day ? `${day[0]} · ${day[1]} min` : "Rest",
    );
  }
}

async function nextWeek(page: Page, weekStart: string): Promise<string> {
  const next = addDays(weekStart, 7);
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page).toHaveURL(new RegExp(`/calendar\\?week=${next}$`));
  return next;
}

const FIRST_PLAN: Plan = {
  Monday: ["Mobility", 20],
  Wednesday: ["Shadowboxing", 35],
  Friday: ["Kettlebell", 30],
};

test("first template: weeks seen before it exist follow it, weeks ahead too", async ({
  page,
}) => {
  await resetPlanUser();
  const thisWeek = startOfIsoWeek(todayUtc());

  // Before any template: the calendar plans rest days, here and a few weeks ahead.
  await page.goto("/calendar");
  let week = thisWeek;
  await expectWeek(page, week, {});
  for (let i = 0; i < 3; i++) {
    week = await nextWeek(page, week);
    await expectWeek(page, week, {});
  }

  await page.getByRole("link", { name: "Edit template" }).click();
  await expect(page).toHaveURL(/\/calendar\/template$/);
  await expect(
    visible(page.getByText("Active: the plan follows this program.")),
  ).toBeVisible();
  await fillTemplate(page, FIRST_PLAN);

  // This week from today, the weeks already seen, and new weeks, one after another.
  await page.getByRole("link", { name: "Back to calendar" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  week = thisWeek;
  await expectWeek(page, week, FIRST_PLAN);
  for (let i = 0; i < 6; i++) {
    week = await nextWeek(page, week);
    await expectWeek(page, week, FIRST_PLAN);
  }
});

test("a new program edited via ?program= takes over only once it's active", async ({
  page,
  context,
}) => {
  await resetPlanUser();
  const next = addDays(startOfIsoWeek(todayUtc()), 7);
  await page.goto("/calendar/template");
  await fillTemplate(page, FIRST_PLAN);

  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Weekend plan");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\/template\?program=/);
  const weekend: Plan = { Saturday: ["Conditioning", 40] };
  await fillTemplate(page, weekend);
  // My plan has training days, so the new one isn't made active on its own.
  await expect(
    visible(page.getByText("The calendar follows My plan.")),
  ).toBeVisible();

  // Another tab: the calendar still follows My plan.
  const calendar = await context.newPage();
  await calendar.goto(`/calendar?week=${next}`);
  await expectWeek(calendar, next, FIRST_PLAN);
  await calendar.close();

  await page.getByRole("button", { name: "Make it active" }).click();
  await expect(
    visible(page.getByText("Active: the plan follows this program.")),
  ).toBeVisible();
  await page.goto(`/calendar?week=${next}`);
  await expectWeek(page, next, weekend);
});

test("the first real program becomes active when saved", async ({ page }) => {
  await resetPlanUser();
  const next = addDays(startOfIsoWeek(todayUtc()), 7);
  // The calendar first: "My plan" is created, empty, and the weeks plan as rest.
  await page.goto(`/calendar?week=${next}`);
  await expectWeek(page, next, {});

  await page.goto("/calendar/template");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Her plan");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\/template\?program=/);
  const herPlan: Plan = {
    Tuesday: ["Kettlebell", 30],
    Thursday: ["Mobility", 20],
    Sunday: ["Shadowboxing", 25],
  };
  await fillTemplate(page, herPlan);
  await expect(
    visible(page.getByText("Active: the plan follows this program.")),
  ).toBeVisible();

  await page.goto(`/calendar?week=${next}`);
  await expectWeek(page, next, herPlan);
  await nextWeek(page, next);
  await expectWeek(page, addDays(next, 7), herPlan);
});
