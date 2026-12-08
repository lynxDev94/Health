import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Play } from "lucide-react";
import { z } from "zod";

import { Column, Columns } from "@/components/layout/columns";
import { BackButton } from "@/components/workouts/back-button";
import { type ChartPoint, E1rmChart } from "@/components/workouts/e1rm-chart";
import { ExerciseThumb } from "@/components/workouts/exercise-thumb";
import { MediaCredits } from "@/components/workouts/media-credits";
import { requireAppUser } from "@/lib/auth/session";
import { resolveExerciseMedia } from "@/lib/exercises/media";
import { best1RM } from "@/lib/rules/workouts/one-rep-max";
import { createClient } from "@/lib/supabase/server";
import { MOVEMENT_LABELS } from "@/lib/workouts/constants";
import { formatKg } from "@/lib/workouts/format";
import {
  type HistoryEntry,
  getExerciseBySlug,
  getExerciseHistory,
  getSimilarExercises,
} from "@/lib/workouts/queries";
import { capitalise } from "@/lib/workouts/view-model";

export const metadata: Metadata = { title: "Exercise · Health" };

const slugSchema = z
  .string()
  .max(160)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export default async function ExercisePage({
  params,
}: PageProps<"/exercises/[slug]">) {
  const { slug } = await params;
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) notFound();

  const user = await requireAppUser();
  const exercise = await getExerciseBySlug(parsed.data);
  if (!exercise) notFound();

  const supabase = await createClient();
  const [history, alternatives, ownMedia] = await Promise.all([
    getExerciseHistory(user.id, exercise.id, 100),
    getSimilarExercises(exercise, 3),
    resolveExerciseMedia(supabase, [exercise]),
  ]);
  // Alternatives only show thumbnails: don't sign their GIFs.
  const media = await resolveExerciseMedia(supabase, alternatives, {
    thumbsOnly: true,
  });
  const own = ownMedia.get(exercise.id);
  const progress = progressOf(history);
  const youtube =
    exercise.youtube_url ??
    `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise.name} exercise form`)}`;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-2">
        <BackButton fallback="/train" />
        <h1 className="text-center font-display text-[28px] leading-none font-extrabold tracking-[0.04em] uppercase">
          {exercise.name}
        </h1>
        <span className="w-11 shrink-0" />
      </header>

      <Columns className="lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Column className="lg:sticky lg:top-8">
          <figure className="flex flex-col gap-1">
            <div className="flex h-60 items-center justify-center overflow-hidden rounded-[20px] bg-muted md:h-80 lg:h-96">
              {own?.src ? (
                // eslint-disable-next-line @next/next/no-img-element -- private signed URL, must not hit the image optimiser
                <img
                  src={own.src}
                  alt={`${exercise.name} demonstration`}
                  fetchPriority="high"
                  decoding="async"
                  className="size-full object-contain"
                />
              ) : (
                <span className="flex flex-col items-center gap-1.5 text-muted-foreground">
                  <Play size={36} fill="currentColor" aria-hidden="true" />
                  <span className="text-xs">No animation yet</span>
                </span>
              )}
            </div>
            {own?.attribution ? (
              <figcaption className="text-right text-[10px] text-muted-foreground">
                {own.attribution}
              </figcaption>
            ) : null}
          </figure>

          <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
            {exercise.equipment ? (
              <Tag>{capitalise(exercise.equipment)}</Tag>
            ) : null}
            {exercise.movement_pattern ? (
              <Tag>{MOVEMENT_LABELS[exercise.movement_pattern]}</Tag>
            ) : null}
            {exercise.primary_muscles.map((m) => (
              <Tag key={m} primary>
                {capitalise(m)}
              </Tag>
            ))}
            {exercise.secondary_muscles.slice(0, 4).map((m) => (
              <Tag key={m} outline>
                {capitalise(m)}
              </Tag>
            ))}
          </ul>
        </Column>
        <Column>
          {exercise.instructions.length > 0 ? (
            <section aria-labelledby="how-to" className="flex flex-col gap-2">
              <h2
                id="how-to"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                HOW TO
              </h2>
              <ol className="flex flex-col gap-2">
                {exercise.instructions.map((step, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-[1.4]">
                    <span className="font-display text-lg leading-none font-extrabold text-primary-text">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          <a
            href={youtube}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-track text-sm font-semibold"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="5" width="20" height="14" rx="4" />
              <path d="M10 9l5 3-5 3z" fill="currentColor" />
            </svg>
            Watch on YouTube
          </a>

          <section
            aria-labelledby="progress"
            className="flex flex-col gap-2 rounded-[18px] bg-surface p-4"
          >
            <div className="flex items-baseline justify-between">
              <h2
                id="progress"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                MY PROGRESS · EST. 1-REP MAX
              </h2>
              {progress.change ? (
                <span className="text-[13px] font-bold text-primary-text">
                  {progress.change}
                </span>
              ) : null}
            </div>
            {progress.latest ? (
              <div className="flex items-end gap-3.5">
                <div>
                  <div className="font-display text-4xl leading-[0.9] font-extrabold">
                    {formatKg(progress.latest)}
                    <span className="text-base text-muted-foreground"> KG</span>
                  </div>
                  {progress.bestSet ? (
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      Best set {progress.bestSet}
                    </div>
                  ) : null}
                </div>
                <E1rmChart points={progress.points} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Log a weighted set to see your progress.
              </p>
            )}
          </section>

          {alternatives.length > 0 ? (
            <section
              aria-labelledby="alternatives"
              className="flex flex-col gap-2"
            >
              <h2
                id="alternatives"
                className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
              >
                ALTERNATIVES
              </h2>
              <ul className="grid grid-cols-3 gap-2">
                {alternatives.map((alt) => (
                  <li key={alt.id}>
                    <Link
                      href={`/exercises/${alt.slug}`}
                      className="flex h-full flex-col gap-1.5 rounded-[14px] border border-track bg-surface p-2"
                    >
                      <ExerciseThumb
                        src={media.get(alt.id)?.thumbSrc ?? null}
                        className="h-11 w-full rounded-[10px]"
                      />
                      <span className="text-xs leading-[1.3] font-semibold capitalize">
                        {alt.name}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <MediaCredits
                attributions={alternatives.map(
                  (a) => media.get(a.id)?.attribution ?? null,
                )}
              />
            </section>
          ) : null}
        </Column>
      </Columns>
    </div>
  );
}

function Tag({
  children,
  primary,
  outline,
}: {
  children: React.ReactNode;
  primary?: boolean;
  outline?: boolean;
}) {
  return (
    <li
      className={
        primary
          ? "rounded-[10px] bg-primary px-2.5 py-1.25 text-xs font-bold text-primary-foreground"
          : outline
            ? "rounded-[10px] border border-track px-2.5 py-1 text-xs font-semibold text-foreground-soft"
            : "rounded-[10px] bg-muted px-2.5 py-1.25 text-xs font-semibold"
      }
    >
      {children}
    </li>
  );
}

function progressOf(history: HistoryEntry[]) {
  const points: ChartPoint[] = [];
  let bestSet: string | null = null;
  let bestValue = 0;
  for (const entry of [...history].reverse()) {
    const value = best1RM(entry.sets);
    if (value === null) continue;
    points.push({ date: entry.date, value });
    if (value >= bestValue) {
      bestValue = value;
      const top = entry.sets
        .filter((s) => s.done && s.weightKg !== null && s.reps !== null)
        .sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0))[0];
      bestSet = top ? `${formatKg(top.weightKg ?? 0)} × ${top.reps}` : null;
    }
  }
  const first = points[0];
  const latest = points.at(-1);
  let change: string | null = null;
  if (first && latest && points.length > 1) {
    const diff = latest.value - first.value;
    const weeks = Math.max(
      1,
      Math.round(
        (Date.parse(latest.date) - Date.parse(first.date)) / (7 * 86_400_000),
      ),
    );
    change = `${diff >= 0 ? "+" : "−"}${formatKg(Math.abs(diff))} kg in ${weeks} wk`;
  }
  return { points, latest: latest?.value ?? null, bestSet, change };
}
