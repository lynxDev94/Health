import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { lookUpVideo } = await import("./oembed");

function respond(status: number, body: unknown = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("lookUpVideo", () => {
  it("returns the title and channel of an embeddable video", async () => {
    respond(200, { title: " Hip Mobility ", author_name: "Yoga With Adriene" });
    expect(await lookUpVideo("GffXQl3zvUI")).toEqual({
      ok: true,
      title: "Hip Mobility",
      channel: "Yoga With Adriene",
    });
    const url = String(vi.mocked(fetch).mock.calls[0]?.[0]);
    expect(url).toMatch(/^https:\/\/www\.youtube\.com\/oembed\?/);
    expect(url).toContain(encodeURIComponent("watch?v=GffXQl3zvUI"));
  });

  it("tells a video that can't be embedded from one that doesn't exist", async () => {
    respond(401);
    expect(await lookUpVideo("GffXQl3zvUI")).toEqual({
      ok: false,
      reason: "not_embeddable",
    });
    respond(404);
    expect(await lookUpVideo("GffXQl3zvUI")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("fails cleanly on network errors and odd answers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    expect(await lookUpVideo("GffXQl3zvUI")).toEqual({
      ok: false,
      reason: "failed",
    });
    respond(200, { nope: true });
    expect(await lookUpVideo("GffXQl3zvUI")).toEqual({
      ok: false,
      reason: "failed",
    });
  });

  it("ignores the e2e stub on Vercel", async () => {
    vi.stubEnv("E2E_OEMBED_STUB", "1");
    vi.stubEnv("VERCEL", "1");
    respond(404);
    expect((await lookUpVideo("GffXQl3zvUI")).ok).toBe(false);
  });
});
