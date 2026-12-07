import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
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
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: isCI ? "npm run start" : "npm run dev",
    port: PORT,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
