import { defineConfig, devices, type Project } from "@playwright/test";

import { AUTH_STATE_PATH } from "./e2e/test-user";

const PORT = 3000;
const isCI = Boolean(process.env.CI);
// Signed-in flows need the local Supabase stack (CI e2e-db job); they never run
// against production.
const withSupabase = process.env.E2E_SUPABASE === "1";

const mobile = devices["Pixel 7"];
const iphone = devices["iPhone 13"];
/** Specs for iPhone-only bugs, also run in WebKit (Safari's engine). */
const WEBKIT_SPECS = /food-meal-chips.db.spec.ts$/;

const dbProjects: Project[] = [
  { name: "setup", testMatch: /auth\.setup\.ts$/, use: { ...mobile } },
  {
    name: "db",
    testMatch: /\.db\.spec\.ts$/,
    dependencies: ["setup"],
    use: { ...mobile, storageState: AUTH_STATE_PATH },
  },
  {
    name: "db-webkit",
    testMatch: WEBKIT_SPECS,
    dependencies: ["setup"],
    use: { ...iphone, storageState: AUTH_STATE_PATH },
  },
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // The db specs share one test user (one active-session slot, one plan): run them one
  // at a time.
  workers: withSupabase ? 1 : undefined,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile-chromium",
      // Touch, mobile UA and a phone viewport (Chromium engine).
      testIgnore: [/auth\.setup\.ts$/, /\.db\.spec\.ts$/],
      use: { ...mobile },
    },
    ...(withSupabase ? dbProjects : []),
  ],
  webServer: {
    command: isCI ? "npm run start" : "npm run dev",
    port: PORT,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    // The db specs add an own video: its YouTube lookup is stubbed (never in production).
    env: withSupabase ? { E2E_OEMBED_STUB: "1" } : {},
  },
});
