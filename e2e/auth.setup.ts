import { expect, test as setup } from "@playwright/test";

import { signIn } from "./sign-in";
import {
  AUTH_STATE_PATH,
  E2E_USER,
  ONBOARD_AUTH_STATE_PATH,
  ONBOARD_USER,
  PLAN_AUTH_STATE_PATH,
  PLAN_USER,
} from "./test-user";
import { visible } from "./visible";

setup("sign in the e2e user", async ({ page, baseURL }) => {
  await signIn(page, baseURL, E2E_USER);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "HABITS THIS WEEK" }),
  ).toBeVisible();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});

setup("sign in the onboarding user", async ({ page, baseURL }) => {
  await signIn(page, baseURL, ONBOARD_USER);
  // Signed in: the app answers with onboarding (or Today, if a retried run finished it).
  await page.goto("/onboarding/about");
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  // Scoped to <main>: the streamed page can leave a hidden copy in the DOM.
  await expect(
    visible(page.getByRole("main").getByLabel("BIRTH YEAR")),
  ).toBeVisible();
  await page.context().storageState({ path: ONBOARD_AUTH_STATE_PATH });
});

setup("sign in the first-time planning user", async ({ page, baseURL }) => {
  await signIn(page, baseURL, PLAN_USER);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings$/);
  await page.context().storageState({ path: PLAN_AUTH_STATE_PATH });
});
