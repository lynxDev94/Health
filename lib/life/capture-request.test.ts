import { describe, expect, it } from "vitest";

import { captureStatus, parseCaptureRequest } from "./capture-request";

const TOKEN = "lc_" + "a".repeat(43);
const auth = `Bearer ${TOKEN}`;
const json = "application/json";

describe("parseCaptureRequest", () => {
  it("reads a JSON title and notes", () => {
    expect(
      parseCaptureRequest({
        authorization: auth,
        contentType: json,
        body: JSON.stringify({ title: " Call mechanic ", notes: " brakes " }),
      }),
    ).toEqual({
      ok: true,
      request: { token: TOKEN, title: "Call mechanic", notes: "brakes" },
    });
  });

  it("makes the title one line and accepts null notes", () => {
    expect(
      parseCaptureRequest({
        authorization: auth,
        contentType: json,
        body: JSON.stringify({ title: "Call\n mechanic\r\n", notes: null }),
      }),
    ).toEqual({
      ok: true,
      request: { token: TOKEN, title: "Call mechanic", notes: null },
    });
  });

  it("takes a plain-text body as the title", () => {
    const result = parseCaptureRequest({
      authorization: auth,
      contentType: "text/plain",
      body: "Buy oats",
    });
    expect(result).toEqual({
      ok: true,
      request: { token: TOKEN, title: "Buy oats", notes: null },
    });
  });

  it("answers 401 without a well-formed bearer token, whatever the body", () => {
    for (const authorization of [null, TOKEN, "Bearer short", `Basic ${TOKEN}`])
      expect(
        parseCaptureRequest({ authorization, contentType: json, body: "{}" }),
      ).toEqual({ ok: false, status: 401 });
  });

  it("answers 400 for a missing, empty or too long title or notes", () => {
    for (const body of [
      "not json",
      "{}",
      JSON.stringify({ title: "   " }),
      JSON.stringify({ title: "x".repeat(201) }),
      JSON.stringify({ title: "ok", notes: "x".repeat(4001) }),
      JSON.stringify({ title: 5 }),
    ])
      expect(
        parseCaptureRequest({ authorization: auth, contentType: json, body }),
      ).toEqual({ ok: false, status: 400 });
  });
});

describe("captureStatus", () => {
  it("maps outcomes to generic answers", () => {
    expect(captureStatus("ok").status).toBe(201);
    expect(captureStatus("unauthorized")).toEqual({
      status: 401,
      body: { ok: false, error: "Unauthorized" },
    });
    expect(captureStatus("rate_limited").status).toBe(429);
    expect(captureStatus("invalid").status).toBe(400);
    expect(captureStatus("error").status).toBe(500);
  });
});
