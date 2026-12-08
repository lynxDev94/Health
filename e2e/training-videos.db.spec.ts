import { type Page, expect, test } from "@playwright/test";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// YouTube is never reached: thumbnails and the player script are blocked, and the
// own-video lookup is stubbed on the server (E2E_OEMBED_STUB, CI only).
test.describe.configure({ mode: "serial" });

const HIP_MOBILITY = "12 Minute Hip Mobility Routine";

async function blockYouTube(page: Page) {
  await page.route(
    /^https:\/\/(www\.youtube\.com|www\.youtube-nocookie\.com|i\.ytimg\.com)\//,
    (route) => route.abort(),
  );
}

/** A retry can find the previous attempt's session still open: discard it first. */
async function discardActiveSession(page: Page) {
  await page.goto("/train");
  const resume = page.getByRole("link", { name: "Resume workout" });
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
  await blockYouTube(page);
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
    page.getByRole("button", { name: new RegExp(HIP_MOBILITY) }),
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
  // A stand-in for YouTube's player API: ready, 13:54 long, then playing.
  await page.addInitScript(() => {
    type Events = {
      onReady: (e: { target: unknown }) => void;
      onStateChange: (e: { data: number }) => void;
    };
    class Player {
      constructor(_el: HTMLElement, options: { events: Events }) {
        window.setTimeout(() => {
          options.events.onReady({ target: this });
          options.events.onStateChange({ data: 1 });
        }, 0);
      }
      getDuration() {
        return 834;
      }
      pauseVideo() {}
      destroy() {}
    }
    Object.assign(window, { YT: { Player } });
  });

  await page.goto("/train/follow-along?type=mobility&length=short");
  await page.getByRole("button", { name: new RegExp(HIP_MOBILITY) }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: HIP_MOBILITY })).toBeVisible();

  const timer = page.getByRole("timer", { name: "Time played here" });
  await expect(timer).toContainText("of 13:54");
  await page.clock.fastForward("02:00");
  await expect(timer).toContainText(/Played here: 2:0\d of 13:54/);

  await page.getByRole("button", { name: "DONE" }).click();
  await expect(page.getByText(/Logged as 2 min/)).toBeVisible();
  await expect(page.getByRole("button", { name: "7 of 10" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the video" }).click();
  await expect(timer).toBeVisible();

  // Leave nothing open for the next test.
  await page.getByRole("button", { name: "DONE" }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Discard workout" }).click();
  await expect(page).toHaveURL(/\/train$/);
});

test("log a follow-along watched elsewhere", async ({ page }) => {
  await discardActiveSession(page);
  await blockYouTube(page);

  await page.goto("/train/follow-along?type=mobility&length=short");
  await page.getByRole("button", { name: new RegExp(HIP_MOBILITY) }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  // The player script is blocked: the plain embed takes over, without counting time.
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
  await page.goto("/train/follow-along");
  const title = "Test video abcdefghijk";
  const card = page.getByRole("listitem").filter({ hasText: title });

  // A retry may find the first attempt's video: remove it first.
  if (await card.isVisible()) {
    page.once("dialog", (dialog) => void dialog.accept());
    await card.getByRole("button", { name: `Remove ${title}` }).click();
    await expect(card).toHaveCount(0);
  }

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
