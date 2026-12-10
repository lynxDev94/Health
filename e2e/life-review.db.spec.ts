import { expect, type Page, test } from "@playwright/test";

import { reviewWeekStart } from "@/lib/rules/gtd/review";

import { clearLifeReview } from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Life L5: the weekly review. The e2e user's day is the UTC date (day start 00:00).
const STEPS = [
  { title: "Empty the inbox", path: "/life/lists/inbox?review=inbox" },
  { title: "Clear Focus and pick fresh", path: "/life?review=focus" },
  { title: "Check Waiting", path: "/life/lists/waiting?review=waiting" },
  {
    title: "Look at Scheduled",
    path: "/life/lists/scheduled?review=scheduled",
  },
  { title: "Review every project", path: "/life/projects?review=projects" },
  { title: "Skim Someday", path: "/life/lists/someday?review=someday" },
] as const;

const todayUtc = () => new Date().toISOString().slice(0, 10);

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
  await clearLifeReview(reviewWeekStart(todayUtc()));
});

test.afterAll(async () => {
  await clearLifeReview(reviewWeekStart(todayUtc()));
});

async function expectProgress(page: Page, done: number) {
  await expect(
    visible(page.getByText(`${done} of 7 steps`, { exact: true })),
  ).toBeVisible();
}

/** Sunday and Monday the Focus card asks for the review; other days it stays away. */
async function expectReviewCard(page: Page, open: boolean) {
  await page.goto("/life");
  const card = page.getByRole("link", { name: /^Weekly review/ });
  const weekday = new Date().getUTCDay();
  if (open && (weekday === 0 || weekday === 1)) {
    await expect(card).toBeVisible();
  } else {
    await expect(card).toHaveCount(0);
  }
}

test("the weekly review walks through its 7 steps, each from its own list", async ({
  page,
}) => {
  await expectReviewCard(page, true);

  await page.goto("/life/review");
  await expect(
    page.getByRole("heading", { name: "Weekly review", level: 1 }),
  ).toBeVisible();
  await expectProgress(page, 0);

  // Back to review leaves the step as it was.
  await page.getByRole("link", { name: "Continue: Empty the inbox" }).click();
  await expect(page).toHaveURL(/\/life\/lists\/inbox\?review=inbox$/);
  const bar = page.getByRole("region", { name: "Weekly review" });
  await expect(bar).toContainText("step 1 of 7");
  await bar.getByRole("link", { name: "Back to review" }).click();
  await expect(page).toHaveURL(/\/life\/review$/);
  await expectProgress(page, 0);

  for (const [index, step] of STEPS.entries()) {
    await page.getByRole("link", { name: `Continue: ${step.title}` }).click();
    await expect(page).toHaveURL(
      new RegExp(`${step.path.replace(/[?]/g, "\\?")}$`),
    );
    const stepBar = page.getByRole("region", { name: "Weekly review" });
    await expect(stepBar).toContainText(`step ${index + 1} of 7`);
    await expect(stepBar).toContainText(step.title);
    if (step.title === "Review every project") {
      // Work below the list (a project's pages) keeps the bar.
      await page.getByRole("link", { name: "New project" }).click();
      await expect(page).toHaveURL(/\/life\/projects\/new$/);
      await expect(stepBar).toContainText("step 5 of 7");
    }
    await stepBar.getByRole("button", { name: "Mark step done" }).click();
    await expect(page).toHaveURL(/\/life\/review$/);
    await expectProgress(page, index + 1);
    await expect(
      page.getByRole("link", { name: new RegExp(`^${step.title} \\(done\\)`) }),
    ).toBeVisible();
  }

  // Brain dump: the row opens capture right here; Finish completes the review.
  await page.getByRole("button", { name: /^Brain dump/ }).click();
  const capture = page.getByRole("dialog", { name: "Capture" });
  await expect(capture).toBeVisible();
  await capture.getByRole("button", { name: "Close" }).click();
  await expect(capture).toBeHidden();

  await page.getByRole("button", { name: "Finish review" }).click();
  await expectProgress(page, 7);
  await expect(
    visible(page.getByText("Review done", { exact: true })),
  ).toBeVisible();

  // Undo reopens the last step; finishing again sticks.
  await page.getByRole("button", { name: "Undo" }).click();
  await expectProgress(page, 6);
  await page.getByRole("button", { name: "Finish review" }).click();
  await expectProgress(page, 7);

  await page.reload();
  await expectProgress(page, 7);
  await expect(
    visible(page.getByText("Review done", { exact: true })),
  ).toBeVisible();

  await expectReviewCard(page, false);
});

test("the step bar only shows on its own list", async ({ page }) => {
  await page.goto("/life/lists/someday?review=waiting");
  await expect(
    page.getByRole("heading", { name: /^Someday/, level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Weekly review" })).toHaveCount(
    0,
  );

  await page.goto("/life/lists/waiting?review=nonsense");
  await expect(
    page.getByRole("heading", { name: /^Waiting/, level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Weekly review" })).toHaveCount(
    0,
  );

  // Leaving a step's pages forgets the step: Projects later has no bar.
  await page.goto("/life/projects?review=projects");
  await expect(
    page.getByRole("region", { name: "Weekly review" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Lists" })
    .click();
  await expect(page).toHaveURL(/\/life\/lists$/);
  await page.goto("/life/projects");
  await expect(
    page.getByRole("heading", { name: /^Projects/, level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Weekly review" })).toHaveCount(
    0,
  );
});
