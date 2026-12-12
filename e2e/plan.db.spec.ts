import { expect, type Locator, type Page, test } from "@playwright/test";

import { resetPlan } from "./db-cleanup";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Plan batch 1: turn Plan on and open the app in it → a weekly item → the right days in
// the month and the Day view → done with Undo → "Only this day" edit and delete →
// turn Plan off and its pages go elsewhere.

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetPlan();
});

test.afterAll(async () => {
  await resetPlan();
});

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** ISO weekday 1 (Mon) … 7 (Sun) of "YYYY-MM-DD". */
function isoWeekday(date: string): number {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

function nextMonth(date: string): string {
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
}

/** The first day of `month` on this weekday. */
function firstWeekday(month: string, weekday: number): string {
  for (let day = 1; day <= 7; day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    if (isoWeekday(date) === weekday) return date;
  }
  throw new Error("unreachable");
}

/** The month grid's name for a day: "6 January, 1 item". */
function dayName(date: string): RegExp {
  const day = Number(date.slice(8, 10));
  const month = MONTHS[Number(date.slice(5, 7)) - 1];
  return new RegExp(`^${day} ${month}(,|$)`);
}

/** Today as the app sees it: the ringed day of the month grid. */
async function appToday(page: Page): Promise<string> {
  const href = await visible(
    page.locator('a[aria-current="date"]'),
  ).getAttribute("href");
  const date = href?.split("/").pop();
  if (!date) throw new Error("No today in the month grid.");
  return date;
}

/**
 * Taps a visually hidden radio or checkbox's label, as a user does. The inner locator
 * starts at the page: `has` is matched inside each label.
 */
async function tapLabel(
  page: Page,
  scope: Page | Locator,
  role: "radio" | "checkbox",
  name: string,
) {
  await visible(scope.locator("label"))
    .filter({ has: page.getByRole(role, { name, exact: true }) })
    .click();
}

/** The item's done circle in TODAY (UPCOMING lists its next days too). */
function todayDone(page: Page): Locator {
  return page
    .getByRole("region", { name: /^TODAY/ })
    .getByRole("button", { name: `Done: ${TITLE}` });
}

/** The next Server Action reply (a POST with a Next-Action header). */
function actionReply(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.request().headers()["next-action"] !== undefined,
  );
}

let today = "";
const TITLE = "Pottery";

test("Plan on in Settings, and the app opens in it", async ({ page }) => {
  await page.goto("/settings");
  const planSwitch = page.getByRole("switch", { name: "Plan" });
  await expect(planSwitch).toHaveAttribute("aria-checked", "false");
  const switched = actionReply(page);
  await planSwitch.click();
  await expect(planSwitch).toHaveAttribute("aria-checked", "true");
  expect((await switched).ok()).toBe(true);

  // Wait for the save to land before opening the app again.
  const saved = actionReply(page);
  // Tap the chip's label, as a user does (the radio itself is visually hidden).
  const planStart = page.getByRole("radio", { name: "Plan" });
  await tapLabel(page, page, "radio", "Plan");
  await expect(planStart).toBeChecked();
  expect((await saved).ok()).toBe(true);
  // In main: Next's route announcer is an (empty) alert outside it.
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);

  await page.goto("/");
  await expect(page).toHaveURL(/\/plan$/);
  await expect(
    page.getByRole("button", { name: "Switch space, current: Plan" }),
  ).toBeVisible();
});

test("A weekly item shows on its days in the month and the Day view", async ({
  page,
}) => {
  await page.goto("/plan");
  today = await appToday(page);
  const todayWeekday = isoWeekday(today);
  // Tuesday, Saturday and today's weekday, from today.
  const weekdays = new Set([2, 6, todayWeekday]);

  await page.getByRole("button", { name: "Add", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "New" });
  await sheet.getByRole("textbox", { name: "Title" }).fill(TITLE);
  await visible(sheet.getByLabel("From")).fill("18:00");
  await visible(sheet.getByLabel("To")).fill("19:30");
  const weekly = sheet.getByRole("radio", { name: "Weekly" });
  await tapLabel(page, sheet, "radio", "Weekly");
  await expect(weekly).toBeChecked();
  for (const [index, name] of WEEKDAYS.entries()) {
    const on = weekdays.has(index + 1);
    const box = sheet.getByRole("checkbox", { name, exact: true });
    if ((await box.isChecked()) !== on)
      await tapLabel(page, sheet, "checkbox", name);
    await expect(box).toBeChecked({ checked: on });
  }
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();

  // Today's list has it.
  await expect(todayDone(page)).toBeVisible();

  // Next month: its first Tuesday and Saturday have it; a weekday not chosen doesn't.
  const month = nextMonth(today);
  const other = [1, 2, 3, 4, 5, 6, 7].find((day) => !weekdays.has(day)) ?? 1;
  await page.goto(`/plan/calendar?month=${month}`);
  for (const day of [2, 6]) {
    await expect(
      page.getByRole("link", { name: dayName(firstWeekday(month, day)) }),
    ).toHaveAccessibleName(/, 1 item/);
  }
  await expect(
    page.getByRole("link", { name: dayName(firstWeekday(month, other)) }),
  ).not.toHaveAccessibleName(/item/);

  await page
    .getByRole("link", { name: dayName(firstWeekday(month, 2)) })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/plan/day/${firstWeekday(month, 2)}$`),
  );
  await expect(
    page.getByRole("button", { name: new RegExp(`^${TITLE}`) }),
  ).toContainText("18:00–19:30");

  await page.goto(`/plan/day/${firstWeekday(month, other)}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("button", { name: new RegExp(`^${TITLE}`) }),
  ).toHaveCount(0);
});

test("Done strikes today's item; Undo brings it back", async ({ page }) => {
  await page.goto("/plan");
  const done = todayDone(page);
  await done.click();
  await expect(done).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(done).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(todayDone(page)).toHaveAttribute("aria-pressed", "false");
});

test("Only this day: an edit and a delete change just that day", async ({
  page,
}) => {
  const month = nextMonth(today);
  const tuesday = firstWeekday(month, 2);
  const saturday = firstWeekday(month, 6);
  const nextTuesday = new Date(`${tuesday}T00:00:00Z`);
  nextTuesday.setUTCDate(nextTuesday.getUTCDate() + 7);
  const laterTuesday = nextTuesday.toISOString().slice(0, 10);

  // Edit one Tuesday: a later time and a new title, that day only.
  await page.goto(`/plan/day/${tuesday}`);
  await page.getByRole("button", { name: new RegExp(`^${TITLE}`) }).click();
  const sheet = page.getByRole("dialog", { name: "Edit" });
  await sheet.getByRole("textbox", { name: "Title" }).fill("Pottery late");
  await visible(sheet.getByLabel("From")).fill("20:00");
  await visible(sheet.getByLabel("To")).fill("21:00");
  await sheet.getByRole("button", { name: "Save" }).click();
  await sheet.getByRole("button", { name: "Only this day" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("button", { name: /^Pottery late/ }),
  ).toContainText("20:00–21:00");
  await expect(
    page.getByRole("button", { name: new RegExp(`^${TITLE}(?! late)`) }),
  ).toHaveCount(0);

  await page.goto(`/plan/day/${laterTuesday}`);
  await expect(
    page.getByRole("button", { name: new RegExp(`^${TITLE}(?! late)`) }),
  ).toContainText("18:00–19:30");

  // Delete one Saturday.
  await page.goto(`/plan/day/${saturday}`);
  await page.getByRole("button", { name: new RegExp(`^${TITLE}`) }).click();
  const edit = page.getByRole("dialog", { name: "Edit" });
  await edit.getByRole("button", { name: "Delete" }).click();
  await edit.getByRole("button", { name: "Only this day" }).click();
  await expect(edit).toBeHidden();
  await expect(
    page.getByRole("button", { name: new RegExp(`^${TITLE}`) }),
  ).toHaveCount(0);

  await page.goto(`/plan/calendar?month=${month}`);
  await expect(
    page.getByRole("link", { name: dayName(saturday) }),
  ).not.toHaveAccessibleName(/item/);
  await expect(
    page.getByRole("link", { name: dayName(tuesday) }),
  ).toHaveAccessibleName(/, 1 item/);
});

test("Plan off: its pages go to the home space", async ({ page }) => {
  await page.goto("/settings");
  const planSwitch = page.getByRole("switch", { name: "Plan" });
  const saved = actionReply(page);
  await planSwitch.click();
  await expect(planSwitch).toHaveAttribute("aria-checked", "false");
  expect((await saved).ok()).toBe(true);
  // Plan was the start space: the app now opens where it was left off.
  await expect(page.getByRole("radio", { name: "Last used" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Plan" })).toHaveCount(0);

  for (const path of ["/plan", "/plan/calendar", `/plan/day/${today}`]) {
    await page.goto(path);
    await expect(page).not.toHaveURL(/\/plan/);
  }
  await expect(
    page.getByRole("button", { name: /^Switch space/ }),
  ).toBeVisible();
});
