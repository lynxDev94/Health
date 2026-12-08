"use server";

import { revalidatePath } from "next/cache";

import { requireAppUser } from "@/lib/auth/session";
import { lookUpVideo } from "@/lib/follow-along/oembed";
import { type AddVideoInput, addVideoSchema } from "@/lib/follow-along/schema";
import { curatedVideo } from "@/lib/follow-along/videos";
import { videoIdFromUrl } from "@/lib/follow-along/video-url";
import { videoMinutes } from "@/lib/rules/follow-along/library";
import { createClient } from "@/lib/supabase/server";
import { videoIdSchema } from "@/lib/workouts/schema";

export type ActionResult = { ok: true } | { ok: false; error: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
const LOOKUP_ERRORS = {
  not_embeddable:
    "The owner of this video doesn't allow it to play inside other apps. Pick another one.",
  not_found: "YouTube doesn't know this video. Check the link.",
  failed: "Couldn't reach YouTube. Try again in a moment.",
} as const;

async function context() {
  await requireAppUser();
  return createClient();
}

/** Adds a video to the user's own list, after YouTube confirms it can be embedded. */
export async function addUserVideo(
  input: AddVideoInput,
): Promise<ActionResult> {
  const supabase = await context();
  const parsed = addVideoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid request.",
    };
  }
  const videoId = videoIdFromUrl(parsed.data.url);
  if (!videoId) {
    return {
      ok: false,
      error:
        "That isn't a link to one YouTube video (youtube.com/watch… or youtu.be/…). Playlists don't work.",
    };
  }
  if (curatedVideo(videoId)) {
    return { ok: false, error: "That video is already in the library." };
  }

  const found = await lookUpVideo(videoId);
  if (!found.ok) return { ok: false, error: LOOKUP_ERRORS[found.reason] };

  const { error } = await supabase.from("user_videos").insert({
    video_id: videoId,
    title: found.title,
    channel: found.channel,
    minutes: parsed.data.minutes,
    kind: parsed.data.kind,
    level: parsed.data.level,
    tags: parsed.data.tags,
  });
  if (error?.code === "23505") {
    return { ok: false, error: "You've already added this video." };
  }
  if (error?.code === "23514") {
    return { ok: false, error: "You can keep up to 200 videos." };
  }
  if (error) return { ok: false, error: SAVE_FAILED };

  revalidatePath("/train/follow-along");
  return { ok: true };
}

export async function removeUserVideo(videoId: string): Promise<ActionResult> {
  const supabase = await context();
  const id = videoIdSchema.safeParse(videoId);
  if (!id.success) return { ok: false, error: "Invalid request." };
  const { error } = await supabase
    .from("user_videos")
    .delete()
    .eq("video_id", id.data);
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/train/follow-along");
  return { ok: true };
}

/**
 * The player knows the real length once the video loads: an own video's minutes are
 * corrected to it. Quiet on failure; the typed minutes still work.
 */
export async function saveVideoLength(
  videoId: string,
  seconds: number,
): Promise<void> {
  const supabase = await context();
  const id = videoIdSchema.safeParse(videoId);
  if (!id.success || !Number.isFinite(seconds) || seconds < 30) return;
  const minutes = Math.min(300, videoMinutes(seconds));
  await supabase
    .from("user_videos")
    .update({ minutes })
    .eq("video_id", id.data)
    .neq("minutes", minutes);
}
