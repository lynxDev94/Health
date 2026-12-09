import { WeightChart } from "@/components/body/weight-chart";
import { Column, Columns } from "@/components/layout/columns";
import type { AppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getFoodRange } from "@/lib/food/queries";
import { formatNumber } from "@/lib/format-number";
import { getWeighIns } from "@/lib/profile/queries";
import { getUserTargets } from "@/lib/profile/targets";
import { type WeeklyPoint, weeklySeries } from "@/lib/rules/body/weight-trend";
import {
  type IntakeSummary,
  summarizeIntake,
  type TopFood,
  topFoods,
  trendDayState,
  type TrendDayState,
  type TrendRange,
  trendRangeDates,
} from "@/lib/rules/nutrition/trends";
import type { DayIntake } from "@/lib/rules/nutrition/weekly-average";

import { SegmentLink } from "./food-log-tabs";
import {
  INCOMPLETE_BAR_CLASS,
  type IntakeBar,
  IntakeBars,
} from "./intake-bars";

const RANGES: { id: TrendRange; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
];

const shortDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

function dateLabel(date: IsoDate): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}

/** The Trends tab: daily kcal and protein against targets, a summary, weight and top foods. */
export async function FoodTrends({
  user,
  today,
  range,
}: {
  user: AppUser;
  today: IsoDate;
  range: TrendRange;
}) {
  const { from, to } = trendRangeDates(range, today);
  const [food, { targets }, weighIns] = await Promise.all([
    getFoodRange(user.id, from, to),
    getUserTargets(user.id, today),
    range === "week" ? Promise.resolve([]) : getWeighIns(user.id, today),
  ]);
  const summary = summarizeIntake(food.days, targets, today);
  const days = food.days.map((day) => ({
    ...day,
    state: trendDayState(day, today),
    label: dateLabel(day.date),
  }));
  const bars = (pick: "kcal" | "protein"): IntakeBar[] =>
    days.map((day) => ({ ...day, value: day[pick] }));
  const weights = weeklySeries(weighIns).filter(
    (point) => point.date >= from && point.date <= to,
  );
  const incomplete = days.filter((day) => day.state === "incomplete").length;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Range">
        <ul className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1 lg:max-w-md">
          {RANGES.map((option) => (
            <li key={option.id}>
              <SegmentLink
                href={`/food?view=trends&range=${option.id}`}
                current={option.id === range}
              >
                {option.label}
              </SegmentLink>
            </li>
          ))}
        </ul>
      </nav>

      <Columns>
        <Column>
          <SummaryTiles summary={summary} hasTargets={targets !== null} />
          <p className="text-[13px] text-muted-foreground">
            {summary.completeDays === 0
              ? "No fully logged days in this range yet."
              : `Averages and counts use the ${summary.completeDays} of ${summary.daysSoFar} days so far that are fully logged.`}
            {incomplete > 0
              ? ` ${incomplete} not fully logged ${incomplete === 1 ? "day is" : "days are"} outlined and left out.`
              : ""}
          </p>
          <IntakeBars
            title="Calories"
            unit="kcal"
            bars={bars("kcal")}
            target={targets?.kcal ?? null}
            tone="foreground"
            weekdays={range === "week"}
            linkDays={true}
          />
          <IntakeBars
            title="Protein"
            unit="g"
            bars={bars("protein")}
            target={targets?.proteinG ?? null}
            tone="primary"
            weekdays={range === "week"}
            linkDays={false}
          />
          <ChartLegend />
          {range === "week" ? null : <WeightSection points={weights} />}
        </Column>
        <Column>
          <TopFoodList
            title="Top foods by calories"
            foods={topFoods(food.items, "kcal")}
            pick="kcal"
          />
          <TopFoodList
            title="Top foods by protein"
            foods={topFoods(food.items, "protein")}
            pick="protein"
          />
          <p className="text-[11px] text-muted-foreground">
            Top foods count every meal logged in the range.
          </p>
          <DayTable days={days} />
        </Column>
      </Columns>
    </div>
  );
}

function SummaryTiles({
  summary,
  hasTargets,
}: {
  summary: IntakeSummary;
  hasTargets: boolean;
}) {
  const ofDays = (count: number | null) =>
    count === null ? "–" : `${count} of ${summary.completeDays}`;
  return (
    <dl className="grid grid-cols-2 gap-3">
      <Tile
        label="AVG KCAL"
        value={
          summary.averageKcal === null ? "–" : formatNumber(summary.averageKcal)
        }
        note="per fully logged day"
      />
      <Tile
        label="AVG PROTEIN"
        value={
          summary.averageProtein === null ? "–" : `${summary.averageProtein} g`
        }
        note="per fully logged day"
      />
      <Tile
        label="PROTEIN HIT"
        value={ofDays(summary.proteinHitDays)}
        note={hasTargets ? "days at or over target" : "no target yet"}
      />
      <Tile
        label="KCAL ON TARGET"
        value={ofDays(summary.kcalOnTargetDays)}
        note={hasTargets ? "days within ±10 %" : "no target yet"}
      />
    </dl>
  );
}

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="rounded-[18px] bg-surface p-4">
      <dt className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
        {label}
      </dt>
      <dd className="font-display text-[28px] leading-tight font-extrabold">
        {value}
      </dd>
      <dd className="text-xs text-muted-foreground">{note}</dd>
    </div>
  );
}

function ChartLegend() {
  return (
    <ul
      aria-label="Legend"
      className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground"
    >
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block size-3 rounded-[3px] bg-foreground-soft"
        />
        kcal
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block size-3 rounded-[3px] bg-primary"
        />
        Protein
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`inline-block size-3 rounded-[3px] ${INCOMPLETE_BAR_CLASS} border-b-2`}
        />
        Not fully logged (left out)
      </li>
      <li className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block w-4 border-t-2 border-dashed border-foreground"
        />
        Target
      </li>
      <li>Tap a day to open it</li>
    </ul>
  );
}

function WeightSection({ points }: { points: WeeklyPoint[] }) {
  const first = points[0];
  const last = points.at(-1);
  return (
    <section aria-labelledby="trend-weight" className="flex flex-col gap-2">
      <h2 id="trend-weight" className="text-[13px] font-semibold">
        Weight, weekly
      </h2>
      {first && last && points.length > 1 ? (
        <>
          <div className="rounded-[18px] bg-surface p-3">
            <WeightChart
              points={points}
              target={null}
              label={`Weight from ${first.weightKg} kg on ${dateLabel(first.date)} to ${last.weightKg} kg on ${dateLabel(last.date)}`}
            />
          </div>
          <p className="flex justify-between text-[11px] text-muted-foreground">
            <span>
              {dateLabel(first.date)} · {first.weightKg} kg
            </span>
            <span>
              {dateLabel(last.date)} · {last.weightKg} kg
            </span>
          </p>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">
          Not enough weigh-ins in this range for a line.
        </p>
      )}
    </section>
  );
}

function TopFoodList({
  title,
  foods,
  pick,
}: {
  title: string;
  foods: TopFood[];
  pick: "kcal" | "protein";
}) {
  return (
    <section aria-labelledby={`top-${pick}`} className="flex flex-col gap-2">
      <h2
        id={`top-${pick}`}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
      >
        {title}
      </h2>
      {foods.length === 0 ? (
        <p className="rounded-[18px] bg-surface px-3.5 py-4 text-sm text-muted-foreground">
          Nothing logged in this range.
        </p>
      ) : (
        <ol className="divide-y divide-border rounded-[18px] bg-surface px-3.5">
          {foods.map((food) => (
            <li
              key={food.name}
              className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 break-words">
                {food.name}
                <span className="text-muted-foreground"> · {food.times}×</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {pick === "kcal"
                  ? `${formatNumber(food.kcal)} kcal`
                  : `${food.protein} g`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The same days as a table, for screen readers and exact numbers. */
function DayTable({
  days,
}: {
  days: readonly (DayIntake & { state: TrendDayState; label: string })[];
}) {
  const logged = days.filter(
    (day) => day.state === "complete" || day.state === "incomplete",
  );
  if (logged.length === 0) return null;
  return (
    <details className="rounded-[18px] bg-surface px-3.5">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
        Show days as a table
      </summary>
      <table className="mb-3 w-full text-sm">
        <thead className="text-left text-[11px] text-muted-foreground">
          <tr>
            <th className="py-1 font-semibold">Day</th>
            <th className="py-1 text-right font-semibold">kcal</th>
            <th className="py-1 text-right font-semibold">Protein</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {logged.map((day) => (
            <tr key={day.date} className="border-t border-border">
              <td className="py-1.5">
                {day.label}
                {day.state === "incomplete" ? (
                  <span className="text-muted-foreground"> · partial</span>
                ) : null}
              </td>
              <td className="py-1.5 text-right">
                {formatNumber(Math.round(day.kcal))}
              </td>
              <td className="py-1.5 text-right">{Math.round(day.protein)} g</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
