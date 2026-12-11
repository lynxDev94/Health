import Link from "next/link";

import { formatEurosRounded } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { formatMonth, formatMonthLong } from "@/lib/money/format";
import {
  type CategoryBar,
  changeDirection,
  type Delta,
  type Facts,
  type Insight,
  type Trend,
} from "@/lib/rules/money/insights";
import { cn } from "@/lib/utils";

import { ColorDot } from "./pill";

/** Where it went (22c): donut and facts, bars vs limit and usual, trend, worth knowing. */

const DONUT_RADIUS = 52;
const DONUT_LENGTH = 2 * Math.PI * DONUT_RADIUS;

function byId(categories: readonly MoneyCategory[]) {
  return new Map(categories.map((category) => [category.id, category]));
}

/** Each category's arc: its length and where it starts, around the circle. */
function donutSegments(bars: readonly CategoryBar[], totalCents: number) {
  const shown = bars.filter((bar) => bar.amountCents > 0);
  const lengths = shown.map(
    (bar) => (bar.amountCents / totalCents) * DONUT_LENGTH,
  );
  return shown.map((bar, i) => ({
    bar,
    length: lengths[i] ?? 0,
    offset: lengths.slice(0, i).reduce((sum, length) => sum + length, 0),
  }));
}

export function SummaryCard({
  bars,
  totalCents,
  facts,
  categories,
  caption,
}: {
  bars: readonly CategoryBar[];
  totalCents: number;
  facts: Facts;
  categories: readonly MoneyCategory[];
  /** under the total: "spent · day 6" */
  caption: string;
}) {
  const names = byId(categories);
  const segments = donutSegments(bars, totalCents);
  const top = facts.top ? names.get(facts.top.categoryId) : undefined;
  const over = facts.overLimit
    .map((id) => names.get(id)?.name)
    .filter((name) => name !== undefined);
  return (
    <section className="flex items-center gap-4 rounded-[20px] bg-surface p-4">
      <div className="relative size-35 shrink-0">
        <svg
          viewBox="0 0 140 140"
          role="img"
          aria-label={`Spending by category, ${formatEurosRounded(totalCents)} total`}
          className="size-full -rotate-90"
        >
          <circle
            cx="70"
            cy="70"
            r={DONUT_RADIUS}
            fill="none"
            strokeWidth="16"
            className="stroke-muted"
          />
          {segments.map(({ bar, length, offset: start }) => (
            <circle
              key={bar.categoryId}
              cx="70"
              cy="70"
              r={DONUT_RADIUS}
              fill="none"
              strokeWidth="16"
              // The category's colour is the user's data (one of eight).
              stroke={names.get(bar.categoryId)?.color}
              strokeDasharray={`${length} ${DONUT_LENGTH - length}`}
              strokeDashoffset={-start}
            />
          ))}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[26px] leading-none font-extrabold">
            {formatEurosRounded(totalCents)}
          </span>
          <span className="text-[11px] text-muted-foreground">{caption}</span>
        </span>
      </div>
      <dl className="flex min-w-0 flex-col gap-2 text-[13px]">
        <div>
          <dt className="inline text-muted-foreground">Top: </dt>
          <dd className="inline font-bold">
            {top && facts.top ? `${top.name} ${facts.top.percent}%` : "—"}
          </dd>
        </div>
        <div>
          <dt className="inline text-muted-foreground">Over limit: </dt>
          <dd
            className={cn(
              "inline font-bold",
              over.length > 0 && "text-primary-text",
            )}
          >
            {over.length > 0 ? over.join(", ") : "none"}
          </dd>
        </div>
        {facts.vsUsualPercent !== null ? (
          <div>
            <dt className="inline text-muted-foreground">vs usual: </dt>
            <dd className="inline font-bold">
              {facts.vsUsualPercent > 0 ? "+" : ""}
              {facts.vsUsualPercent}%
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

function DeltaLabel({ delta }: { delta: Delta | null }) {
  if (delta === null) return null;
  switch (delta.kind) {
    case "up":
      return (
        <span className="text-xs font-bold text-primary-text">
          ▲ {delta.percent}%
        </span>
      );
    case "down":
      return (
        <span className="text-xs text-muted-foreground">
          ▼ {delta.percent}%
        </span>
      );
    case "new":
      return <span className="text-xs font-bold text-primary-text">▲ new</span>;
    case "same":
      return <span className="text-xs text-muted-foreground">≈ usual</span>;
  }
}

export function CategoryBars({
  bars,
  categories,
  selected,
  hrefFor,
}: {
  bars: readonly CategoryBar[];
  categories: readonly MoneyCategory[];
  selected: string | null;
  hrefFor: (categoryId: string) => string;
}) {
  const names = byId(categories);
  const scale = Math.max(
    1,
    ...bars.map((bar) => Math.max(bar.amountCents, bar.limitCents ?? 0)),
  );
  return (
    <ul className="flex flex-col">
      {bars.map((bar) => {
        const category = names.get(bar.categoryId);
        if (!category) return null;
        const over =
          bar.limitCents !== null && bar.amountCents > bar.limitCents;
        const active = bar.categoryId === selected;
        return (
          <li key={bar.categoryId}>
            <Link
              href={hrefFor(bar.categoryId)}
              scroll={false}
              replace
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex min-h-14 flex-col justify-center gap-1.5 rounded-xl px-2 py-2",
                active && "bg-muted",
              )}
            >
              <span className="flex items-center gap-2">
                <ColorDot color={category.color} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {category.name}
                </span>
                <DeltaLabel delta={bar.delta} />
                <span className="w-14 text-right text-sm font-bold">
                  {formatEurosRounded(bar.amountCents)}
                </span>
              </span>
              <span className="relative h-2.5 rounded-full bg-muted">
                <span
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full",
                    over && "bg-primary",
                  )}
                  style={{
                    width: `${(bar.amountCents / scale) * 100}%`,
                    // The category's colour unless over its limit (accent).
                    backgroundColor: over ? undefined : category.color,
                  }}
                />
                {bar.limitCents !== null ? (
                  <span
                    aria-hidden="true"
                    className="absolute -inset-y-0.5 w-0.5 rounded-full bg-foreground"
                    style={{ left: `${(bar.limitCents / scale) * 100}%` }}
                  />
                ) : null}
              </span>
              {bar.limitCents !== null ? (
                <span className="sr-only">
                  Limit {formatEurosRounded(bar.limitCents)}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const CHART_WIDTH = 300;
const CHART_HEIGHT = 90;

export function TrendCard({
  category,
  trend,
}: {
  category: MoneyCategory;
  trend: Trend;
}) {
  const points = trend.points;
  const max = Math.max(1, ...points.map((point) => point.amountCents));
  const step = points.length > 1 ? CHART_WIDTH / (points.length - 1) : 0;
  const coords = points.map((point, i) => ({
    x: points.length > 1 ? i * step : CHART_WIDTH / 2,
    y: CHART_HEIGHT - (point.amountCents / max) * (CHART_HEIGHT - 10) - 5,
  }));
  const first = points[0];
  const last = points.at(-1);
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <ColorDot color={category.color} />
          {category.name} over time
        </h2>
        <span className="text-xs text-muted-foreground">
          Tap a category above
        </span>
      </div>
      <svg
        viewBox={`-6 0 ${CHART_WIDTH + 12} ${CHART_HEIGHT}`}
        role="img"
        aria-label={
          first && last
            ? `${category.name} per period, from ${formatEurosRounded(first.amountCents)} to ${formatEurosRounded(last.amountCents)}`
            : `${category.name} per period`
        }
        className="h-24 w-full"
        preserveAspectRatio="none"
      >
        <polyline
          points={coords.map(({ x, y }) => `${x},${y}`).join(" ")}
          fill="none"
          strokeWidth="2.5"
          strokeLinejoin="round"
          // The category's colour is the user's data (one of eight).
          stroke={category.color}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex justify-between text-[11px] text-muted-foreground">
        {points.map((point) => (
          <span key={point.start}>
            {formatMonth(point.start)}
            {point.partial ? "*" : ""}
          </span>
        ))}
      </div>
      <p className="text-[13px] text-foreground-soft">{trendSentence(trend)}</p>
    </section>
  );
}

function trendSentence(trend: Trend): string {
  if (!trend.change)
    return "A trend shows after two finished periods. * = so far.";
  const since = formatMonthLong(trend.change.since);
  const amount = formatEurosRounded(Math.abs(trend.change.cents));
  switch (changeDirection(trend.change.cents)) {
    case "up":
      return `Up ${amount} since ${since}. * = so far.`;
    case "down":
      return `Down ${amount} since ${since}. * = so far.`;
    case "same":
      return `About the same since ${since}. * = so far.`;
  }
}

export function WorthKnowing({
  insights,
  categories,
}: {
  insights: readonly Insight[] | null;
  categories: readonly MoneyCategory[];
}) {
  const names = byId(categories);
  return (
    <section aria-labelledby="worth-knowing" className="flex flex-col gap-1">
      <h2
        id="worth-knowing"
        className="text-[11px] font-bold tracking-[0.1em] text-primary-text uppercase"
      >
        Worth knowing
      </h2>
      {insights === null ? (
        <p className="py-2 text-sm text-muted-foreground">
          Comes after 3 paydays.
        </p>
      ) : insights.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">
          Nothing stands out this time.
        </p>
      ) : (
        <ul className="flex flex-col">
          {insights.map((insight) => {
            const row = insightRow(insight, names);
            return (
              <li
                key={insight.kind}
                className="flex items-start gap-3 border-b border-border py-3 last:border-b-0"
              >
                <span className="mt-1.5">
                  <ColorDot color={row.color} />
                </span>
                <span className="min-w-0 flex-1 text-[13px] text-foreground-soft">
                  {row.text}
                </span>
                <span className="text-sm font-bold">{row.value}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A category deleted since: the muted text colour. */
const NEUTRAL = "var(--muted-foreground)";

function insightRow(
  insight: Insight,
  names: Map<string, MoneyCategory>,
): { color: string; text: string; value: string } {
  switch (insight.kind) {
    case "fastest": {
      const category = names.get(insight.categoryId);
      return {
        color: category?.color ?? NEUTRAL,
        text: `${category?.name ?? "A category"} is your fastest-growing category: up vs your 3-period average.`,
        value: `+${insight.percent}%`,
      };
    }
    case "rising": {
      const category = names.get(insight.categoryId);
      return {
        color: category?.color ?? NEUTRAL,
        text: `${category?.name ?? "A category"} has gone up three periods in a row.`,
        value: `+${formatEurosRounded(insight.cents)}`,
      };
    }
    case "repeating": {
      const first = insight.charges[0];
      const names3 = insight.charges.slice(0, 3).map((charge) => charge.note);
      const more = insight.charges.length - names3.length;
      return {
        color: (first && names.get(first.categoryId)?.color) ?? NEUTRAL,
        text: `Repeating charges: ${insight.charges.length} (${names3.join(", ")}${more > 0 ? ` and ${more} more` : ""}).`,
        value: `${formatEurosRounded(insight.monthlyCents)}/mo`,
      };
    }
  }
}
