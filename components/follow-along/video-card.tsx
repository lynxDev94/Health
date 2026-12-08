"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { removeUserVideo } from "@/app/(app)/train/follow-along/actions";
import { startFollowAlong } from "@/app/(app)/train/actions";
import {
  KIND_LABELS,
  LEVEL_LABELS,
  type Video,
} from "@/lib/follow-along/types";
import { thumbnailUrl } from "@/lib/follow-along/video-url";
import { videoMinutes } from "@/lib/rules/follow-along/library";
import { callAction } from "@/lib/workouts/call-action";

/** A library video: tap to start it as a workout; own videos can be removed. */
export function VideoCard({ video }: { video: Video }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const minutes = videoMinutes(video.seconds);

  const run = (
    action: () => Promise<{ ok: true } | { ok: false; error: string }>,
  ) =>
    startTransition(async () => {
      setError(null);
      const result = await callAction(action);
      if (!result.ok) setError(result.error);
    });

  return (
    <li className="flex flex-col overflow-hidden rounded-[18px] bg-surface">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => startFollowAlong(video.id))}
        className="flex flex-col text-left disabled:opacity-60"
      >
        <span className="relative block aspect-video w-full bg-track">
          {/* eslint-disable-next-line @next/next/no-img-element -- small YouTube still, lazy; no optimiser round trip */}
          <img
            src={thumbnailUrl(video.id)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
          <span className="absolute right-2 bottom-2 rounded-md bg-inverse px-1.5 py-0.5 text-xs font-bold text-inverse-foreground tabular-nums">
            {minutes} min
          </span>
        </span>
        <span className="flex flex-col gap-1 p-3.5">
          <span className="line-clamp-2 text-[15px] leading-snug font-semibold">
            {pending ? "Starting…" : video.title}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[
              video.own ? "Yours" : null,
              KIND_LABELS[video.kind],
              LEVEL_LABELS[video.level],
              video.channel,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </button>
      {video.own ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Remove "${video.title}" from your videos?`)) {
              run(() => removeUserVideo(video.id));
            }
          }}
          aria-label={`Remove ${video.title}`}
          className="mx-3.5 mb-2 flex h-11 items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground"
        >
          <Trash2 size={16} aria-hidden="true" />
          Remove
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="px-3.5 pb-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
