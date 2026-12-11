import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";

import { MoneyColumn, MoneyHeader } from "@/components/money/money-header";
import { pillClass } from "@/components/money/pill";
import {
  CategoryBars,
  SummaryCard,
  TrendCard,
  WorthKnowing,
} from "@/components/money/where-it-went";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { CHART_RANGES, getCharts } from "@/lib/money/charts";
import { getMoneyOverview } from "@/lib/money/overview";

export const metadata: Metadata = { title: "Charts · Money" };

const paramsSchema = z.object({
  range: z.enum(["this", "last", "three", "year"]).catch("this"),
  cat: z.uuid().nullable().catch(null),
});

/** Where it went (22c): the period chips, donut and facts, bars, trend, worth knowing. */
export default async function MoneyChartsPage({
  searchParams,
}: PageProps<"/money/charts">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const raw = await searchParams;
  const params = paramsSchema.parse({
    range: typeof raw.range === "string" ? raw.range : "this",
    cat: typeof raw.cat === "string" ? raw.cat : null,
  });
  const overview = await getMoneyOverview(user.id, today);
  if (!overview) redirect("/money/setup");
  const charts = await getCharts(overview, params.range, params.cat, today);
  const hrefWith = (next: { range?: string; cat?: string | null }) => {
    const search = new URLSearchParams();
    const range = next.range ?? params.range;
    if (range !== "this") search.set("range", range);
    const cat = next.cat === undefined ? params.cat : next.cat;
    if (cat) search.set("cat", cat);
    const qs = search.toString();
    return qs ? `/money/charts?${qs}` : "/money/charts";
  };
  const selected = charts?.trend?.categoryId ?? null;
  const trendCategory = overview.categories.find((c) => c.id === selected);
  const caption =
    params.range === "this" && overview.current
      ? `spent · day ${overview.current.day}`
      : "spent";

  return (
    <>
      <MoneyHeader user={user} />
      <MoneyColumn>
        <h1 className="font-display text-[40px] leading-[0.9] font-extrabold uppercase">
          Where it went
        </h1>
        <nav
          aria-label="Period"
          className="-mr-5 flex gap-2 overflow-x-auto py-0.5 pr-5 md:mr-0 md:pr-0"
        >
          {CHART_RANGES.map((range) => (
            <Link
              key={range.value}
              href={hrefWith({ range: range.value })}
              scroll={false}
              replace
              aria-current={params.range === range.value ? "true" : undefined}
              className={pillClass(params.range === range.value)}
            >
              {range.label}
            </Link>
          ))}
        </nav>

        {charts === null ? (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            Charts start with your first salary.
          </p>
        ) : charts.breakdown.bars.every((bar) => bar.amountCents === 0) &&
          params.range !== "this" ? (
          <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
            {params.range === "year"
              ? "Nothing spent in the last 12 months."
              : params.range === "last" && overview.finishedPeriods > 0
                ? "Nothing spent in the last period."
                : "Not enough finished periods yet for this view."}
          </p>
        ) : (
          <>
            <SummaryCard
              bars={charts.breakdown.bars}
              totalCents={charts.breakdown.totalCents}
              facts={charts.facts}
              categories={overview.categories}
              caption={caption}
            />
            <p className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-3 w-0.5 rounded-full bg-foreground"
                />
                Your limit
              </span>
              {charts.breakdown.usualTotalCents !== null ? (
                <span>
                  ▲ vs your 3-period average
                  {params.range === "this" ? ", same days" : ""}
                </span>
              ) : null}
            </p>
            <CategoryBars
              bars={charts.breakdown.bars}
              categories={overview.categories}
              selected={selected}
              hrefFor={(categoryId) => hrefWith({ cat: categoryId })}
            />
          </>
        )}

        {charts?.trend && trendCategory ? (
          <TrendCard category={trendCategory} trend={charts.trend.trend} />
        ) : null}
        {charts ? (
          <WorthKnowing
            insights={charts.insights}
            categories={overview.categories}
          />
        ) : null}
      </MoneyColumn>
    </>
  );
}
