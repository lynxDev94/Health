import { describe, expect, it } from "vitest";

import type { Video } from "@/lib/follow-along/types";
import { CURATED_VIDEOS } from "@/lib/follow-along/videos";

import {
  filterVideos,
  filtersQuery,
  lengthForMinutes,
  lengthOf,
  loggedSeconds,
  parseFilters,
  videoMinutes,
} from "./library";

const video = (over: Partial<Video>): Video => ({
  id: "aaaaaaaaaaa",
  title: "A",
  channel: null,
  seconds: 600,
  kind: "yoga",
  level: "beginner",
  tags: [],
  own: false,
  ...over,
});

describe("lengthOf", () => {
  it("buckets by the minutes shown on the card", () => {
    expect(videoMinutes(634)).toBe(11);
    expect(lengthOf(900)).toBe("short"); // 15:00
    expect(lengthOf(920)).toBe("short"); // 15:20 shows 15 min
    expect(lengthOf(946)).toBe("medium"); // 15:46 shows 16 min
    expect(lengthOf(1829)).toBe("medium"); // 30:29 shows 30 min
    expect(lengthOf(1830)).toBe("long"); // 30:30 shows 31 min
  });
});

describe("filterVideos", () => {
  const videos = [
    video({ id: "long-yoga-1", seconds: 2400 }),
    video({
      id: "short-mob-1",
      seconds: 700,
      kind: "mobility",
      level: "advanced",
    }),
    video({ id: "mid-stretch", seconds: 1200, kind: "stretching" }),
  ];

  it("keeps everything without filters, shortest first", () => {
    expect(
      filterVideos(videos, { kind: null, length: null, level: null }).map(
        (v) => v.id,
      ),
    ).toEqual(["short-mob-1", "mid-stretch", "long-yoga-1"]);
  });

  it("combines type, length and level", () => {
    expect(
      filterVideos(videos, { kind: "yoga", length: "long", level: "beginner" }),
    ).toHaveLength(1);
    expect(
      filterVideos(videos, {
        kind: "mobility",
        length: null,
        level: "beginner",
      }),
    ).toEqual([]);
  });
});

describe("parseFilters and filtersQuery", () => {
  it("round-trips known values and drops the rest", () => {
    const filters = parseFilters({
      type: "yoga",
      length: "medium",
      level: "pro",
    });
    expect(filters).toEqual({ kind: "yoga", length: "medium", level: null });
    expect(filtersQuery(filters)).toBe("?type=yoga&length=medium");
    expect(filtersQuery({ kind: null, length: null, level: null })).toBe("");
    expect(parseFilters({ type: ["yoga", "mobility"] }).kind).toBeNull();
  });
});

describe("lengthForMinutes", () => {
  it("matches a planned length to its bucket", () => {
    expect(lengthForMinutes(null)).toBeNull();
    expect(lengthForMinutes(20)).toBe("medium");
    expect(lengthForMinutes(45)).toBe("long");
  });
});

describe("loggedSeconds", () => {
  it("is the time played, capped at the video's length", () => {
    expect(loggedSeconds({ watchedSeconds: 500.4, videoSeconds: 900 })).toBe(
      500,
    );
    expect(loggedSeconds({ watchedSeconds: 2000, videoSeconds: 900 })).toBe(
      900,
    );
  });
});

describe("curated library", () => {
  it("has 25 unique, well-formed videos across every type and length", () => {
    const ids = CURATED_VIDEOS.map((v) => v.id);
    expect(ids).toHaveLength(25);
    expect(new Set(ids).size).toBe(25);
    for (const v of CURATED_VIDEOS) {
      expect(v.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(v.tags.length).toBeGreaterThan(0);
    }
    expect(new Set(CURATED_VIDEOS.map((v) => v.kind)).size).toBe(3);
    expect(new Set(CURATED_VIDEOS.map((v) => lengthOf(v.seconds))).size).toBe(
      3,
    );
  });
});
