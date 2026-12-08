import { describe, expect, it } from "vitest";

import { isYouTubeVideoUrl } from "./youtube";

describe("isYouTubeVideoUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=abc123",
    "https://www.youtube.com/shorts/abc123XYZ",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube-nocookie.com/embed/abc123",
  ])("accepts %s", (url) => {
    expect(isYouTubeVideoUrl(url)).toBe(true);
  });

  it.each([
    "http://www.youtube.com/watch?v=abc",
    "https://www.youtube.com/redirect?q=https://evil.example",
    "https://youtube.com.evil.example/watch?v=abc",
    "https://www.youtube.com@evil.example/watch",
    "javascript:alert(1)",
    "https://www.youtube.com/",
    "not a url",
  ])("rejects %s", (url) => {
    expect(isYouTubeVideoUrl(url)).toBe(false);
  });
});
