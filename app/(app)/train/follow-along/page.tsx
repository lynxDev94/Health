import type { Metadata } from "next";
import Link from "next/link";

import { BackLink } from "@/components/calendar/back-link";
import { AddVideoForm } from "@/components/follow-along/add-video-form";
import { LibraryFilterBar } from "@/components/follow-along/library-filters";
import { VideoCard } from "@/components/follow-along/video-card";
import { WidePage } from "@/components/layout/wide-page";
import { requireAppUser } from "@/lib/auth/session";
import { getLibrary } from "@/lib/follow-along/queries";
import { filterVideos, parseFilters } from "@/lib/rules/follow-along/library";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Follow-along · Health" };

export default async function FollowAlongPage({
  searchParams,
}: PageProps<"/train/follow-along">) {
  await requireAppUser();
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = parseFilters(params);
  const videos = filterVideos(await getLibrary(supabase), filters);

  return (
    <WidePage>
      <header className="flex items-center gap-2">
        <BackLink href="/train" label="Back to train" />
        <h1 className="font-display text-[30px] leading-none font-extrabold">
          FOLLOW-ALONG
        </h1>
      </header>

      <LibraryFilterBar filters={filters} />

      <section
        aria-labelledby="videos-heading"
        className="flex flex-col gap-2.5"
      >
        <h2
          id="videos-heading"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          {videos.length} {videos.length === 1 ? "VIDEO" : "VIDEOS"}
        </h2>
        {videos.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </ul>
        ) : (
          <p className="rounded-[18px] bg-surface p-4 text-sm text-muted-foreground">
            No videos match these filters.{" "}
            <Link
              href="/train/follow-along"
              className="font-semibold text-primary-text underline"
            >
              Show all
            </Link>
          </p>
        )}
      </section>

      <AddVideoForm />
    </WidePage>
  );
}
