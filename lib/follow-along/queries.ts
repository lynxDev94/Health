import "server-only";

import type { createClient } from "@/lib/supabase/server";

import {
  VIDEO_KINDS,
  VIDEO_LEVELS,
  VIDEO_TAGS,
  type Video,
  type VideoTag,
} from "./types";
import { CURATED_VIDEOS, curatedVideo } from "./videos";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const COLUMNS = "video_id, title, channel, minutes, kind, level, tags";

type UserVideoRow = {
  video_id: string;
  title: string;
  channel: string | null;
  minutes: number;
  kind: string;
  level: string;
  tags: string[];
};

function toVideo(row: UserVideoRow): Video | null {
  const kind = VIDEO_KINDS.find((k) => k === row.kind);
  const level = VIDEO_LEVELS.find((l) => l === row.level);
  if (!kind || !level) return null;
  return {
    id: row.video_id,
    title: row.title,
    channel: row.channel,
    seconds: row.minutes * 60,
    kind,
    level,
    tags: row.tags.filter((t): t is VideoTag =>
      VIDEO_TAGS.some((known) => known === t),
    ),
    own: true,
  };
}

/** The user's own videos (RLS keeps them to the signed-in user), newest first. */
export async function getUserVideos(supabase: Supabase): Promise<Video[]> {
  const { data, error } = await supabase
    .from("user_videos")
    .select(COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load your videos.");
  return (data ?? []).flatMap((row) => toVideo(row) ?? []);
}

/** The curated library plus the user's own videos (an own copy of a curated one wins). */
export async function getLibrary(supabase: Supabase): Promise<Video[]> {
  const own = await getUserVideos(supabase);
  const ownIds = new Set(own.map((v) => v.id));
  return [...own, ...CURATED_VIDEOS.filter((v) => !ownIds.has(v.id))];
}

/** A video the user may play or plan: from the library or their own list. */
export async function findVideo(
  supabase: Supabase,
  videoId: string,
): Promise<Video | null> {
  // Curated ids can't be added as own videos, so the library answers first.
  const curated = curatedVideo(videoId);
  if (curated) return curated;
  const { data, error } = await supabase
    .from("user_videos")
    .select(COLUMNS)
    .eq("video_id", videoId)
    .maybeSingle();
  if (error) throw new Error("Could not load the video.");
  return data ? toVideo(data) : null;
}

/** Which of these ids the user may play or plan, in one query. */
export async function knownVideoIds(
  supabase: Supabase,
  videoIds: string[],
): Promise<Set<string>> {
  const known = new Set(videoIds.filter((id) => curatedVideo(id)));
  const rest = videoIds.filter((id) => !known.has(id));
  if (rest.length === 0) return known;
  const { data, error } = await supabase
    .from("user_videos")
    .select("video_id")
    .in("video_id", rest);
  if (error) throw new Error("Could not load your videos.");
  for (const row of data ?? []) known.add(row.video_id);
  return known;
}
