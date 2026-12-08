import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export const MEDIA_BUCKET = "exercise-media";
/** Long enough for a workout, short enough that a leaked URL soon stops working. */
const SIGNED_URL_SECONDS = 2 * 60 * 60;

export const GYM_VISUAL_ATTRIBUTION = "© Gym visual — https://gymvisual.com/";
export const FREE_EXERCISE_DB_ATTRIBUTION =
  "Image: free-exercise-db (public domain)";

export type MediaFields = {
  id: string;
  media_path: string | null;
  thumb_path: string | null;
  fallback_image_url: string | null;
  media_source: string | null;
};

export type ExerciseMedia = {
  /** animation (GIF) or still image for the detail view */
  src: string | null;
  /** small still for lists */
  thumbSrc: string | null;
  attribution: string | null;
  animated: boolean;
};

const NO_MEDIA: ExerciseMedia = {
  src: null,
  thumbSrc: null,
  attribution: null,
  animated: false,
};

/**
 * One switch: EXERCISE_MEDIA_SOURCE=free_exercise_db turns off the Gym visual GIFs
 * everywhere and uses the public-domain images instead.
 */
function gymVisualEnabled(): boolean {
  return process.env.EXERCISE_MEDIA_SOURCE !== "free_exercise_db";
}

/**
 * Media for many exercises at once: one batch call signs every private path.
 * Missing objects (not imported yet) fall back to the free-exercise-db image.
 */
export async function resolveExerciseMedia(
  supabase: SupabaseClient<Database>,
  exercises: readonly MediaFields[],
  { thumbsOnly = false }: { thumbsOnly?: boolean } = {},
): Promise<Map<string, ExerciseMedia>> {
  const useGymVisual = gymVisualEnabled();
  const paths = new Set<string>();
  if (useGymVisual) {
    for (const e of exercises) {
      if (e.media_source !== "gym_visual") continue;
      if (e.thumb_path) paths.add(e.thumb_path);
      if (!thumbsOnly && e.media_path) paths.add(e.media_path);
    }
  }

  const signed = new Map<string, string>();
  if (paths.size > 0) {
    const { data } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls([...paths], SIGNED_URL_SECONDS);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error)
        signed.set(item.path, item.signedUrl);
    }
  }

  const result = new Map<string, ExerciseMedia>();
  for (const e of exercises) {
    const gif = e.media_path ? signed.get(e.media_path) : undefined;
    const thumb = e.thumb_path ? signed.get(e.thumb_path) : undefined;
    if (gif || thumb) {
      result.set(e.id, {
        src: gif ?? thumb ?? null,
        thumbSrc: thumb ?? null,
        attribution: GYM_VISUAL_ATTRIBUTION,
        animated: Boolean(gif),
      });
    } else if (e.fallback_image_url) {
      result.set(e.id, {
        src: e.fallback_image_url,
        thumbSrc: e.fallback_image_url,
        attribution: FREE_EXERCISE_DB_ATTRIBUTION,
        animated: false,
      });
    } else {
      result.set(e.id, NO_MEDIA);
    }
  }
  return result;
}
