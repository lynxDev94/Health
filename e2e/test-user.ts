// Test-only credentials for the seeded e2e users. They exist only on the local Supabase
// stack (supabase/tests/e2e_seed.sql), which never reaches production.
export const E2E_USER = {
  email: "e2e@example.test",
  password: "e2e-local-only-password",
} as const;

export const AUTH_STATE_PATH = "e2e/.auth/user.json";

/** A user who hasn't been through onboarding (e2e/onboarding.db.spec.ts). */
export const ONBOARD_USER = {
  email: "onboard@example.test",
  password: "onboard-local-only-password",
} as const;

export const ONBOARD_AUTH_STATE_PATH = "e2e/.auth/onboard.json";

/** Onboarded, but no program or plan yet (e2e/calendar-first-time.db.spec.ts). */
export const PLAN_USER = {
  email: "plan@example.test",
  password: "plan-local-only-password",
} as const;

export const PLAN_AUTH_STATE_PATH = "e2e/.auth/plan.json";
