import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FollowAlongPlayer } from "@/components/follow-along/follow-along-player";
import { requireAppUser } from "@/lib/auth/session";
import { findVideo } from "@/lib/follow-along/queries";
import { VIDEO_ID } from "@/lib/follow-along/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Follow-along · Health" };

/** Plays a library video. No session exists until Done logs it. */
export default async function FollowAlongVideoPage({
  params,
}: PageProps<"/train/follow-along/[videoId]">) {
  await requireAppUser();
  const [{ videoId }, supabase] = await Promise.all([params, createClient()]);
  if (!VIDEO_ID.test(videoId)) notFound();
  const video = await findVideo(supabase, videoId);
  if (!video) notFound();

  return (
    <FollowAlongPlayer
      key={video.id}
      video={{
        id: video.id,
        title: video.title,
        channel: video.channel,
        seconds: video.seconds,
        own: video.own,
      }}
    />
  );
}
