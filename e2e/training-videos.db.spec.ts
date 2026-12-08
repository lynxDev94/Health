import { type Page, expect, test } from "@playwright/test";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// YouTube is never reached: thumbnails and the player are blocked, and the
// own-video lookup is stubbed on the server (E2E_OEMBED_STUB, CI only).
test.describe.configure({ mode: "serial" });

const HIP_MOBILITY = "12 Minute Hip Mobility Routine";
const EMBED_ORIGIN = "https://www.youtube-nocookie.com";
const PLAYER_URL = /\/train\/follow-along\/[\w-]{11}$/;

async function blockYouTube(page: Page) {
  await page.route(
    /^https:\/\/(www\.youtube\.com|www\.youtube-nocookie\.com|i\.ytimg\.com)\//,
    (route) => route.abort(),
  );
}

const TEST_VIDEO = "Test video abcdefghijk";

/** A retry can find the own video a failed attempt added: remove it (counts depend on it). */
async function removeTestVideo(page: Page) {
  await page.goto("/train/follow-along");
  const card = page.getByRole("listitem").filter({ hasText: TEST_VIDEO });
  // The streamed page can leave a hidden copy of the heading.
  await expect(
    page.getByText(/^\d+ VIDEOS?$/).filter({ visible: true }),
  ).toBeVisible();
  if (!(await card.isVisible())) return;
  page.once("dialog", (dialog) => void dialog.accept());
  await card.getByRole("button", { name: `Remove ${TEST_VIDEO}` }).click();
  await expect(card).toHaveCount(0);
}

/** A retry can find the previous attempt's session still open: discard it first. */
async function discardActiveSession(page: Page) {
  await page.goto("/train");
  const resume = page.getByRole("link", { name: "Resume workout" });
  // Wait for Train to show either an open workout or the start tiles: isVisible()
  // doesn't wait, and a slow render would skip the discard.
  await expect(
    resume.or(page.getByRole("link", { name: /^Follow-along/ })).first(),
  ).toBeVisible();
  if (!(await resume.isVisible())) return;
  await resume.click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  page.once("dialog", (dialog) => void dialog.accept());
  const discardOnSetup = page.getByRole("button", { name: "Discard workout" });
  const finish = page.getByRole("button", { name: "Finish", exact: true });
  await expect(discardOnSetup.or(finish).first()).toBeVisible();
  if (await discardOnSetup.isVisible()) {
    await discardOnSetup.click();
  } else {
    await finish.click();
    await page
      .getByRole("dialog", { name: "Finish workout" })
      .getByRole("button", { name: "Discard workout" })
      .click();
  }
  await expect(page).toHaveURL(/\/train$/);
}

test("filter the library by type and length", async ({ page }) => {
  // An open workout hides Train's start tiles.
  await discardActiveSession(page);
  await blockYouTube(page);
  await removeTestVideo(page);
  await page.goto("/train");
  await page.getByRole("link", { name: /^Follow-along/ }).click();
  await expect(page).toHaveURL(/\/train\/follow-along$/);
  await expect(page.getByText("25 VIDEOS")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Type" })
    .getByRole("link", { name: "Mobility" })
    .click();
  await expect(page).toHaveURL(/type=mobility/);
  await expect(page.getByText("4 VIDEOS")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Length" })
    .getByRole("link", { name: "≤15 min" })
    .click();
  await expect(page).toHaveURL(/type=mobility&length=short/);
  await expect(page.getByText("1 VIDEO", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: new RegExp(HIP_MOBILITY) }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Length" })
      .getByRole("link", { name: "≤15 min" }),
  ).toHaveAttribute("aria-current", "true");
});

test("the player counts the time a video plays", async ({ page }) => {
  await discardActiveSession(page);
  await blockYouTube(page);
  await page.clock.install();
  await page.goto("/train/follow-along?type=mobility&length=short");
  await page.getByRole("link", { name: new RegExp(HIP_MOBILITY) }).click();
  // The player page: no workout exists until Done.
  await expect(page).toHaveURL(PLAYER_URL);
  await expect(page.getByRole("heading", { name: HIP_MOBILITY })).toBeVisible();

  const timer = page.getByRole("timer", { name: "Time played here" });
  await expect(timer).toContainText("of 13:54");
  // Stand in for the (blocked) embed: it reports that the video plays.
  await expect(async () => {
    await page.evaluate((origin) => {
      const info = { playerState: 1, duration: 834 };
      const data = JSON.stringify({ event: "infoDelivery", info });
      window.dispatchEvent(new MessageEvent("message", { origin, data }));
    }, EMBED_ORIGIN);
    await page.clock.runFor(1500);
    await expect(timer).not.toContainText("Played here: 0:00", {
      timeout: 500,
    });
  }).toPass();
  await page.clock.fastForward("02:00");
  await expect(timer).toContainText(/Played here: 2:0\d of 13:54/);

  await page.getByRole("button", { name: "DONE" }).click();
  await expect(page.getByText(/Logged as 2 min/)).toBeVisible();
  await expect(page.getByRole("button", { name: "7 of 10" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the video" }).click();
  await expect(timer).toBeVisible();

  // Discard asks first (time has played), then leaves nothing behind.
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/train$/);
  await expect(page.getByRole("heading", { name: "TRAIN" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Resume workout" })).toHaveCount(
    0,
  );
});

test("log a follow-along watched elsewhere", async ({ page }) => {
  await discardActiveSession(page);
  await blockYouTube(page);

  await page.goto("/train/follow-along?type=mobility&length=short");
  await page.getByRole("link", { name: new RegExp(HIP_MOBILITY) }).click();
  await expect(page).toHaveURL(PLAYER_URL);
  // The embed is blocked and never answers: time can't be counted.
  await expect(page.getByText(/Time isn't counted/)).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole("button", { name: "DONE" }).click();
  await expect(page.getByText("How long did you follow along?")).toBeVisible();
  // Prefilled with the video's length.
  await expect(page.getByLabel("Duration (minutes)")).toHaveValue("14");
  await page.getByRole("button", { name: "6 of 10" }).click();
  await page.getByRole("button", { name: "SAVE WORKOUT" }).click();

  await expect(page).toHaveURL(/\/$/);
  await page.goto("/train");
  const latest = page
    .getByRole("region", { name: "RECENT" })
    .getByRole("listitem")
    .first();
  await expect(latest).toContainText("Follow-along");
  await expect(latest).toContainText("14 min · load 84");
});

test("add and remove an own video", async ({ page }) => {
  await blockYouTube(page);
  await removeTestVideo(page);
  const card = page.getByRole("listitem").filter({ hasText: TEST_VIDEO });
  const title = TEST_VIDEO;

  const form = page.locator("form").filter({ hasText: "YouTube link" });
  await page.getByText("Add your own video").click();
  await form.getByLabel("YouTube link").fill("https://youtu.be/abcdefghijk");
  await form.getByLabel("Type").selectOption("mobility");
  await form.getByLabel("Minutes").fill("20");
  await form.getByText("Hips", { exact: true }).click();
  await form.getByRole("button", { name: "Add video" }).click();

  await expect(card).toBeVisible();
  await expect(card).toContainText("Yours · Mobility · Beginner");
  await expect(card).toContainText("20 min");

  // A playlist link is refused with a reason.
  await page.getByText("Add your own video").click();
  await form
    .getByLabel("YouTube link")
    .fill("https://www.youtube.com/playlist?list=PL123");
  await form.getByLabel("Minutes").fill("20");
  await form.getByRole("button", { name: "Add video" }).click();
  await expect(form.getByText(/Playlists don't work/)).toBeVisible();

  page.once("dialog", (dialog) => void dialog.accept());
  await card.getByRole("button", { name: `Remove ${title}` }).click();
  await expect(card).toHaveCount(0);
});
