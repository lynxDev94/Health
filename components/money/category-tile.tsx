import Link from "next/link";

import { formatEurosRounded } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * A category on Home (22a, 22b). With a limit: a ring and "€X left / over of €L" (over:
 * accent border). Without: the category colour on the left edge, and what's usual once
 * there are three finished periods.
 */
export function CategoryTile({
  category,
  spentCents,
  usualCents,
}: {
  category: MoneyCategory;
  spentCents: number;
  /** null before three finished periods */
  usualCents: number | null;
}) {
  const limit = category.limitCents;
  const over = limit !== null && spentCents > limit;
  return (
    <Link
      href={`/money/history?cat=${category.id}`}
      className={cn(
        "flex min-h-28 flex-col gap-2 rounded-[18px] bg-surface p-3",
        limit === null
          ? "border-l-4"
          : over
            ? "border-2 border-primary"
            : "border-2 border-transparent",
      )}
      // The category's colour is the user's data (one of eight), not a theme colour.
      style={limit === null ? { borderLeftColor: category.color } : undefined}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-bold">
          {category.name}
        </span>
        {limit !== null ? (
          <LimitRing
            color={category.color}
            share={Math.min(1, spentCents / limit)}
          />
        ) : null}
      </span>
      <span className="font-display text-[26px] leading-none font-extrabold">
        {formatEurosRounded(spentCents)}
      </span>
      <span className="text-xs text-muted-foreground">
        {limit === null ? (
          usualCents === null ? (
            "No limit"
          ) : (
            `≈ usual ${formatEurosRounded(usualCents)}`
          )
        ) : over ? (
          <>
            <span className="font-bold text-primary-text">
              {formatEurosRounded(spentCents - limit)} over
            </span>{" "}
            of {formatEurosRounded(limit)}
          </>
        ) : (
          `${formatEurosRounded(limit - spentCents)} left of ${formatEurosRounded(limit)}`
        )}
      </span>
    </Link>
  );
}

function LimitRing({ color, share }: { color: string; share: number }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 44 44"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="22"
        cy="22"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="5"
        className="stroke-track"
      />
      {share > 0 ? (
        <circle
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${share * RING_LENGTH} ${RING_LENGTH}`}
          transform="rotate(-90 22 22)"
        />
      ) : null}
    </svg>
  );
}
