import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getScanToken = vi.fn<() => Promise<string | null>>();
vi.mock("@/app/(app)/food/new/scan/actions", () => ({ getScanToken }));

const fixture: unknown = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        "../../../backend/tests/fixtures/scan_response.json",
        import.meta.url,
      ),
    ),
    "utf8",
  ),
);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// A fresh module per test, so the cached token doesn't leak between tests.
async function loadClient() {
  vi.resetModules();
  return import("./client");
}

describe("scan client", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    getScanToken.mockReset();
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the token and returns the parsed estimate", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(json(200, fixture));
    const { scanText } = await loadClient();

    const outcome = await scanText("2 eggs");

    expect(outcome.ok).toBe(true);
    const init = fetchMock.mock.calls[0]![1]!;
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer token-1",
    );
    expect(init.body).toBe(JSON.stringify({ text: "2 eggs" }));
  });

  it("sends a photo's hint percent-encoded in a header, not in the URL", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(json(200, fixture));
    const { scanImage } = await loadClient();

    await scanImage(new Blob(["x"]), "photo", undefined, "it’s chicken, 200 g");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("/api/py/food/scan/image?kind=photo");
    expect(new Headers(init!.headers).get("X-Scan-Hint")).toBe(
      encodeURIComponent("it’s chicken, 200 g"),
    );
  });

  it("sends no hint header without a hint", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(json(200, fixture));
    const { scanImage } = await loadClient();

    await scanImage(new Blob(["x"]), "label");

    const init = fetchMock.mock.calls[0]![1]!;
    expect(new Headers(init.headers).has("X-Scan-Hint")).toBe(false);
  });

  it("sends a text scan's hint in the body", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(json(200, fixture));
    const { scanText } = await loadClient();

    await scanText("schnitzel, 180 g", undefined, "it's chicken");

    const init = fetchMock.mock.calls[0]![1]!;
    expect(init.body).toBe(
      JSON.stringify({ text: "schnitzel, 180 g", hint: "it's chicken" }),
    );
  });

  it("retries once with a fresh token after a 401", async () => {
    getScanToken.mockResolvedValueOnce("stale").mockResolvedValueOnce("fresh");
    fetchMock
      .mockResolvedValueOnce(
        json(401, { code: "unauthorized", message: "expired" }),
      )
      .mockResolvedValueOnce(json(200, fixture));
    const { scanText } = await loadClient();

    const outcome = await scanText("2 eggs");

    expect(outcome.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retry = fetchMock.mock.calls[1]![1]!;
    expect(new Headers(retry.headers).get("Authorization")).toBe(
      "Bearer fresh",
    );
  });

  it("passes the server's error code and message through", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(
      json(429, { code: "daily_limit", message: "Limit reached." }),
    );
    const { scanText } = await loadClient();

    expect(await scanText("2 eggs")).toEqual({
      ok: false,
      code: "daily_limit",
      message: "Limit reached.",
    });
  });

  it("asks to reload when there is no session", async () => {
    getScanToken.mockResolvedValue(null);
    const { scanText } = await loadClient();

    const outcome = await scanText("2 eggs");

    expect(outcome).toMatchObject({ ok: false, code: "unauthorized" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports an unreadable success body as invalid output", async () => {
    getScanToken.mockResolvedValue("token-1");
    fetchMock.mockResolvedValue(json(200, { items: "nope" }));
    const { scanText } = await loadClient();

    expect(await scanText("2 eggs")).toMatchObject({
      ok: false,
      code: "invalid_output",
    });
  });
});
