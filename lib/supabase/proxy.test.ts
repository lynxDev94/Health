import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getClaims = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getClaims } })),
}));

const { updateSession } = await import("./proxy");

const AUTH_COOKIE = "sb-project-auth-token=x";

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie } : {},
  });
}

function location(response: Response) {
  return response.headers.get("location");
}

describe("updateSession", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    getClaims.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lets a signed-in user through", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "u1" } },
      error: null,
    });
    const response = await updateSession(request("/", AUTH_COOKIE));
    expect(location(response)).toBeNull();
  });

  it("redirects a private route to /login with the original path", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    const response = await updateSession(request("/habits?week=50"));
    expect(response.status).toBe(303);
    expect(location(response)).toBe(
      "http://localhost:3000/login?next=%2Fhabits%3Fweek%3D50",
    );
  });

  it("fails closed when Supabase throws", async () => {
    getClaims.mockRejectedValue(new Error("network down"));
    const response = await updateSession(request("/", AUTH_COOKIE));
    expect(location(response)).toBe("http://localhost:3000/login");
  });

  it("fails closed when env vars are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await updateSession(request("/", AUTH_COOKIE));
    expect(location(response)).toBe("http://localhost:3000/login");
  });

  it("serves public pages without calling Supabase when there is no session", async () => {
    const response = await updateSession(request("/login"));
    expect(location(response)).toBeNull();
    expect(getClaims).not.toHaveBeenCalled();
  });

  it("still serves public pages when Supabase fails", async () => {
    getClaims.mockRejectedValue(new Error("network down"));
    const response = await updateSession(request("/no-access", AUTH_COOKIE));
    expect(location(response)).toBeNull();
  });
});
