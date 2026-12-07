import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { checkAccess } = await import("./allowlist");

type Client = Parameters<typeof checkAccess>[0];

function clientWith(rpc: () => Promise<unknown>): Client {
  return { rpc } as unknown as SupabaseClient as Client;
}

describe("checkAccess", () => {
  it("is allowed only when the RPC returns true", async () => {
    expect(
      await checkAccess(clientWith(async () => ({ data: true, error: null }))),
    ).toBe("allowed");
    expect(
      await checkAccess(clientWith(async () => ({ data: false, error: null }))),
    ).toBe("denied");
    expect(
      await checkAccess(clientWith(async () => ({ data: null, error: null }))),
    ).toBe("denied");
  });

  it("reports errors separately from denial", async () => {
    expect(
      await checkAccess(
        clientWith(async () => ({ data: null, error: { message: "boom" } })),
      ),
    ).toBe("error");
    expect(
      await checkAccess(
        clientWith(async () => {
          throw new Error("network");
        }),
      ),
    ).toBe("error");
  });
});
