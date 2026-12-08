import { isYouTubeVideoUrl } from "@/lib/workouts/youtube";

import { VIDEO_ID } from "./types";

/**
 * The video id of a link to a single YouTube video (watch, youtu.be, shorts, live,
 * embed), or null: playlists and anything that isn't a YouTube video link are refused.
 */
export function videoIdFromUrl(value: string): string | null {
  if (!isYouTubeVideoUrl(value)) return null;
  const url = new URL(value.trim());
  const id =
    url.hostname === "youtu.be"
      ? url.pathname.split("/")[1]
      : url.pathname === "/watch"
        ? url.searchParams.get("v")
        : url.pathname.startsWith("/playlist")
          ? null
          : url.pathname.split("/")[2];
  return id && VIDEO_ID.test(id) ? id : null;
}

/** The normal watch link, stored with the session so its history links to the video. */
export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function thumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}
