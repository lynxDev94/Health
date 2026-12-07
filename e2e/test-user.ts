// Test-only credentials for the seeded e2e user. They exist only on the local Supabase
// stack (supabase/tests/e2e_seed.sql), which never reaches production.
export const E2E_USER = {
  email: "e2e@example.test",
  password: "e2e-local-only-password",
} as const;

export const AUTH_STATE_PATH = "e2e/.auth/user.json";
