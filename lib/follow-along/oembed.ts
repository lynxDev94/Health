import "server-only";

import { z } from "zod";

import { watchUrl } from "./video-url";

export type OEmbedResult =
  | { ok: true; title: string; channel: string | null }
  | { ok: false; reason: "not_embeddable" | "not_found" | "failed" };

const oembedSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author_name: z.string().trim().max(100).optional(),
});

const TIMEOUT_MS = 5000;

/**
 * Title and channel of a YouTube video from its oEmbed endpoint, which also answers
 * whether the owner allows embedding (401/403 when not). Only the fixed YouTube host is
 * called; the video id is format-checked before it gets here.
 */
export async function lookUpVideo(videoId: string): Promise<OEmbedResult> {
  if (stubbed())
    return {
      ok: true,
      title: `Test video ${videoId}`,
      channel: "Test channel",
    };
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(videoId))}`;
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { ok: false, reason: "failed" };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, reason: "not_embeddable" };
  }
  if (response.status === 400 || response.status === 404) {
    return { ok: false, reason: "not_found" };
  }
  if (!response.ok) return { ok: false, reason: "failed" };
  const parsed = oembedSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success) return { ok: false, reason: "failed" };
  return {
    ok: true,
    title: parsed.data.title,
    channel: parsed.data.author_name || null,
  };
}

/**
 * The signed-in e2e run (local stack in CI) can't depend on YouTube answering a GitHub
 * runner. Never on Vercel, whatever the env says.
 */
function stubbed(): boolean {
  return process.env.E2E_OEMBED_STUB === "1" && !process.env.VERCEL;
}
