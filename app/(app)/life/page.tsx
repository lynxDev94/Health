import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { ReviewIcon } from "@/components/icons";
import { CompleteTaskButton } from "@/components/life/complete-task-button";
import { LifeHeader, LifeTitle } from "@/components/life/life-header";
import { preloadTaskSheet, WithTaskSheet } from "@/components/life/life-screen";
import { PickTop3Button, PickTop3Sheet } from "@/components/life/pick-top3";
import { TaskItem } from "@/components/life/task-item";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { userToday } from "@/lib/dates/user-today";
import { TOP3_ASKED_COOKIE, type Top3Candidate } from "@/lib/life/top3";
import { focusDetail, taskMeta } from "@/lib/life/format";
import {
  countDoneTop3,
  getLifeReview,
  getOpenLifeTasks,
  type LifeTask,
} from "@/lib/life/queries";
import { focusReason, focusView, top3Candidates } from "@/lib/rules/gtd/focus";
import { reviewWeekStart, showReviewCard } from "@/lib/rules/gtd/review";
import { REVIEW_STEPS } from "@/lib/rules/gtd/review-steps";

export const metadata: Metadata = { title: "Focus · Life" };

const NO_REVIEW_CARD = { steps: [], done: true } as const;

/** "Also starred" shows this many rows, then "Show n more". */
const ALSO_SHOWN = 5;

/**
 * Life's start screen (16a): today's top 3, then everything else on Focus. "Pick
 * today's 3" (16b) opens by itself on the first visit of the day without a top 3.
 */
export default async function FocusPage({ searchParams }: PageProps<"/life">) {
  const user = await requireAppUser();
  const today = userToday(user);
  preloadTaskSheet(user.id);
  const [openTasks, doneTop3, review, cookieStore, params] = await Promise.all([
    getOpenLifeTasks(user.id),
    countDoneTop3(user.id, today),
    // The card only shows on Sunday and Monday; other days skip the query.
    showReviewCard(today, false)
      ? getLifeReview(user.id, reviewWeekStart(today))
      : NO_REVIEW_CARD,
    cookies(),
    searchParams,
  ]);
  const view = focusView(openTasks, today);
  const candidates = top3Candidates(openTasks, today);
  const showAll = params.all === "1";
  const also = showAll ? view.also : view.also.slice(0, ALSO_SHOWN);
  const hidden = view.also.length - also.length;

  const toCandidate = (task: LifeTask): Top3Candidate => {
    const reason = focusReason(task, today);
    return {
      id: task.id,
      title: task.title,
      meta: reason ? focusDetail(task, reason, today) : taskMeta(task, today),
    };
  };
  const anyToPick =
    candidates.suggested.length > 0 || candidates.more.length > 0;
  // Picks still open in any list (one moved to Someday leaves Focus but isn't done).
  const openPicks = openTasks.some(
    (task) => task.top3Date === today && task.top3Rank !== null,
  );
  const top3Done = view.top3.length === 0 && doneTop3 > 0 && !openPicks;
  const autoOpen =
    view.top3.length === 0 &&
    doneTop3 === 0 &&
    !openPicks &&
    anyToPick &&
    cookieStore.get(TOP3_ASKED_COOKIE)?.value !== today;

  return (
    <>
      <LifeHeader user={user} />
      {showReviewCard(today, review.done) ? (
        <ReviewCard stepsDone={review.steps.length} />
      ) : null}
      <div className="flex flex-col gap-3.5 md:max-w-2xl">
        <div className="flex items-start justify-between gap-3">
          <LifeTitle
            title="Top 3"
            subtitle="Do these first. Everything else can wait."
          />
          {anyToPick ? (
            <PickTop3Button label="Pick today's 3" variant="star" />
          ) : null}
        </div>
        {view.top3.length > 0 ? (
          <ol className="flex flex-col gap-2.5">
            {view.top3.map((task) => (
              <Top3Card key={task.id} task={task} today={today} />
            ))}
          </ol>
        ) : top3Done ? (
          <div className="flex items-center justify-between gap-3 rounded-[20px] bg-surface p-4">
            <p className="font-display text-2xl font-extrabold uppercase">
              Top 3 done
            </p>
            {anyToPick ? (
              <PickTop3Button label="Pick more?" variant="text" />
            ) : null}
          </div>
        ) : (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            {anyToPick
              ? "No top 3 for today yet. Tap the star to pick them."
              : "Nothing to pick yet. Capture something with +, or move tasks to Next."}
          </p>
        )}
      </div>
      {view.also.length > 0 ? (
        <section
          aria-labelledby="also-on-focus"
          className="flex flex-col gap-1 md:max-w-2xl"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="also-on-focus"
              className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
            >
              Also starred · {view.also.length}
            </h2>
            <PickTop3Button label="Pick top 3" variant="text" />
          </div>
          <WithTaskSheet userId={user.id}>
            <ul className="flex flex-col">
              {also.map(({ task, reason }) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  meta={focusDetail(task, reason, today)}
                  star
                />
              ))}
            </ul>
          </WithTaskSheet>
          {hidden > 0 ? (
            <Link
              href="/life?all=1"
              scroll={false}
              className="flex h-11 items-center justify-center text-sm font-semibold text-primary-text"
            >
              Show {hidden} more
            </Link>
          ) : null}
        </section>
      ) : null}
      <PickTop3Sheet
        suggested={candidates.suggested.map(toCandidate)}
        hasMore={candidates.more.length > 0}
        current={view.top3.map((task) => task.id)}
        autoOpen={autoOpen}
        today={today}
      />
    </>
  );
}

/** Sunday and Monday until it's done: the way into the weekly review. */
function ReviewCard({ stepsDone }: { stepsDone: number }) {
  return (
    <Link
      href="/life/review"
      className="flex min-h-15 items-center gap-3.5 rounded-[20px] bg-surface px-4 py-3 md:max-w-2xl"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <ReviewIcon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">Weekly review</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {stepsDone === 0
            ? "About 20 min · 7 steps"
            : `${stepsDone} of ${REVIEW_STEPS.length} steps · pick up where you left off`}
        </span>
      </span>
      <ChevronRight
        size={16}
        aria-hidden="true"
        className="shrink-0 text-border-strong"
      />
    </Link>
  );
}

function Top3Card({ task, today }: { task: LifeTask; today: IsoDate }) {
  const meta = taskMeta(task, today);
  return (
    <li className="flex items-center gap-3.5 rounded-[20px] bg-primary px-4 py-3.5 text-primary-foreground">
      <span
        aria-hidden="true"
        className="w-6.5 font-display text-5xl leading-none font-extrabold"
      >
        {task.top3Rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-tight font-bold break-words">
          {task.title}
        </p>
        {meta ? <p className="mt-0.5 text-[13px] font-medium">{meta}</p> : null}
      </div>
      <CompleteTaskButton taskId={task.id} title={task.title} variant="card" />
    </li>
  );
}
