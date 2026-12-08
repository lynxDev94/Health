import { describe, expect, it } from "vitest";

import { videoIdFromUrl } from "./video-url";

describe("videoIdFromUrl", () => {
  it("reads the id from the usual video links", () => {
    expect(
      videoIdFromUrl("https://www.youtube.com/watch?v=g6DdOHaAmSQ&t=30"),
    ).toBe("g6DdOHaAmSQ");
    expect(videoIdFromUrl("https://youtu.be/g6DdOHaAmSQ?si=x")).toBe(
      "g6DdOHaAmSQ",
    );
    expect(videoIdFromUrl("https://m.youtube.com/shorts/AGymH_bI-WI")).toBe(
      "AGymH_bI-WI",
    );
    expect(
      videoIdFromUrl("https://www.youtube-nocookie.com/embed/g6DdOHaAmSQ"),
    ).toBe("g6DdOHaAmSQ");
  });

  it("refuses playlists, other sites and malformed ids", () => {
    expect(
      videoIdFromUrl("https://www.youtube.com/playlist?list=PL123"),
    ).toBeNull();
    expect(videoIdFromUrl("https://vimeo.com/123")).toBeNull();
    expect(videoIdFromUrl("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(videoIdFromUrl("http://youtu.be/g6DdOHaAmSQ")).toBeNull();
    expect(videoIdFromUrl("not a url")).toBeNull();
  });
});
