import { describe, expect, it } from "vitest";

import {
  EMBED_ORIGIN,
  embedUrl,
  playerCommand,
  readPlayerMessage,
} from "./youtube-embed";

const msg = (value: unknown) => JSON.stringify(value);

describe("embedUrl", () => {
  it("uses the privacy-enhanced host with the API and inline play on", () => {
    const url = new URL(embedUrl("GffXQl3zvUI", "https://app.example"));
    expect(url.origin).toBe(EMBED_ORIGIN);
    expect(url.pathname).toBe("/embed/GffXQl3zvUI");
    expect(url.searchParams.get("enablejsapi")).toBe("1");
    expect(url.searchParams.get("playsinline")).toBe("1");
    expect(url.searchParams.get("origin")).toBe("https://app.example");
  });
});

describe("readPlayerMessage", () => {
  it("reads state changes and the length", () => {
    expect(
      readPlayerMessage(EMBED_ORIGIN, msg({ event: "onStateChange", info: 1 })),
    ).toEqual({ state: 1, duration: null });
    expect(
      readPlayerMessage(
        EMBED_ORIGIN,
        msg({
          event: "infoDelivery",
          info: { playerState: 2, duration: 833.9, currentTime: 12 },
        }),
      ),
    ).toEqual({ state: 2, duration: 834 });
    expect(
      readPlayerMessage(
        EMBED_ORIGIN,
        msg({ event: "infoDelivery", info: { currentTime: 12 } }),
      ),
    ).toEqual({ state: null, duration: null });
    expect(readPlayerMessage(EMBED_ORIGIN, msg({ event: "onReady" }))).toEqual({
      state: null,
      duration: null,
    });
  });

  it("ignores other origins and anything that isn't the player's JSON", () => {
    const playing = msg({ event: "onStateChange", info: 1 });
    expect(readPlayerMessage("https://www.youtube.com", playing)).toBeNull();
    expect(readPlayerMessage("https://evil.example", playing)).toBeNull();
    expect(readPlayerMessage(EMBED_ORIGIN, "not json")).toBeNull();
    expect(readPlayerMessage(EMBED_ORIGIN, { event: "onReady" })).toBeNull();
    expect(readPlayerMessage(EMBED_ORIGIN, msg([1, 2]))).toBeNull();
    expect(
      readPlayerMessage(
        EMBED_ORIGIN,
        msg({ event: "onStateChange", info: "1" }),
      ),
    ).toEqual({ state: null, duration: null });
    expect(
      readPlayerMessage(
        EMBED_ORIGIN,
        msg({ event: "infoDelivery", info: { duration: -5 } }),
      ),
    ).toEqual({ state: null, duration: null });
  });
});

describe("playerCommand", () => {
  it("is the command message the embed understands", () => {
    expect(JSON.parse(playerCommand("pauseVideo"))).toMatchObject({
      event: "command",
      func: "pauseVideo",
      args: [],
    });
  });
});
