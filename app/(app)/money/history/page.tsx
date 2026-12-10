import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";

import { HistoryRow, RowBody } from "@/components/money/history-row";
import type { HistoryRowView } from "@/components/money/history-row";
import { HistorySearch } from "@/components/money/history-search";
import {
  MoneyColumn,
  MoneyHeader,
  MoneyLabel,
} from "@/components/money/money-header";
import { ColorDot, pillClass } from "@/components/money/pill";
import { type AppUser, requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { amountSearchRange, formatEuros } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { dayHeading, formatShortDate } from "@/lib/money/format";
import { groupByDay, type HistoryItem } from "@/lib/money/history";
import { getMoneyOverview } from "@/lib/money/overview";
import {
  getMoneyHistory,
  HISTORY_LIMIT,
  type MoneyPeriod,
  type MoneyTransaction,
} from "@/lib/money/queries";
import { dayOf } from "@/lib/rules/dates/day-boundary";
import { currentPeriodIndex, periodEnd } from "@/lib/rules/money/budget";

export const metadata: Metadata = { title: "History · Money" };

const paramsSchema = z.object({
  q: z.string().max(100).catch(""),
  cat: z.uuid().nullable().catch(null),
  earlier: z.coerce.number().int().min(0).max(60).catch(0),
});

type Item = HistoryItem & { view: HistoryRowView; editable: boolean };
type Section = { title: string; spentCents: number | null; items: Item[] };

/**
 * History (24a): the current period by default, grouped by day with day totals and the
 * salary that started it; "Earlier periods" adds one period at a time. A search looks
 * through every period. Tap a row to edit it, swipe left to delete it.
 */
export default async function HistoryPage({
  searchParams,
}: PageProps<"/money/history">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const raw = await searchParams;
  const params = paramsSchema.parse({
    q: typeof raw.q === "string" ? raw.q : "",
    cat: typeof raw.cat === "string" ? raw.cat : null,
    earlier: typeof raw.earlier === "string" ? raw.earlier : "0",
  });
  const overview = await getMoneyOverview(user.id, today);
  if (!overview) redirect("/money/setup");
  const { periods, categories } = overview;
  const category = categories.find((c) => c.id === params.cat) ?? null;
  const query = params.q.trim();
  const index = currentPeriodIndex(periods, today);
  const first = query || index < 0 ? null : Math.max(0, index - params.earlier);

  const rows = await getMoneyHistory(user.id, {
    from: first === null ? null : (periods[first]?.startDate ?? null),
    to: null,
    categoryId: category?.id ?? null,
    query,
    amountRange: amountSearchRange(query),
  });
  const items = rows.map((row) => transactionItem(row, categories, user));
  const sections: Section[] =
    first === null
      ? [
          {
            title: query
              ? `${rows.length}${rows.length === HISTORY_LIMIT ? "+" : ""} found`
              : "All",
            spentCents: null,
            items,
          },
        ]
      : periodSections(periods, first, index, items, category === null);

  const hrefWith = (next: { cat?: string | null; earlier?: number }) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    const cat = next.cat === undefined ? category?.id : next.cat;
    if (cat) search.set("cat", cat);
    const earlier = next.earlier ?? 0;
    if (earlier > 0) search.set("earlier", String(earlier));
    const qs = search.toString();
    return qs ? `/money/history?${qs}` : "/money/history";
  };

  return (
    <>
      <MoneyHeader user={user} />
      <MoneyColumn>
        <h1 className="font-display text-[40px] leading-[0.9] font-extrabold uppercase">
          History
        </h1>
        <HistorySearch query={query} categoryId={category?.id ?? null} />
        <nav
          aria-label="Category"
          className="-mr-5 flex gap-2 overflow-x-auto py-0.5 pr-5 md:mr-0 md:flex-wrap md:pr-0"
        >
          <CategoryChipLink
            href={hrefWith({ cat: null })}
            active={category === null}
            label="All"
          />
          {categories.map((c) => (
            <CategoryChipLink
              key={c.id}
              href={hrefWith({ cat: c.id })}
              active={category?.id === c.id}
              label={c.name}
              color={c.color}
            />
          ))}
        </nav>

        {sections.map((section) => (
          <HistorySection key={section.title} section={section} today={today} />
        ))}
        {first !== null && first > 0 ? (
          <Link
            href={hrefWith({ earlier: params.earlier + 1 })}
            scroll={false}
            className="flex h-12 items-center justify-center rounded-[14px] bg-muted text-sm font-semibold"
          >
            Earlier periods
          </Link>
        ) : null}
        {items.length > 0 ? (
          <p className="text-center text-xs text-muted-foreground">
            Swipe left to delete · tap to edit
          </p>
        ) : null}
      </MoneyColumn>
    </>
  );
}

function CategoryChipLink({
  href,
  active,
  label,
  color,
}: {
  href: string;
  active: boolean;
  label: string;
  color?: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      replace
      aria-current={active ? "true" : undefined}
      className={pillClass(active)}
    >
      {color ? <ColorDot color={color} /> : null}
      {label}
    </Link>
  );
}

function HistorySection({
  section,
  today,
}: {
  section: Section;
  today: IsoDate;
}) {
  const groups = groupByDay(section.items);
  return (
    <section className="flex flex-col gap-1">
      <div className="flex justify-between text-[13px] text-muted-foreground">
        <h2>{section.title}</h2>
        {section.spentCents !== null ? (
          <span className="font-semibold text-foreground">
            {formatEuros(section.spentCents)} spent
          </span>
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Nothing here.</p>
      ) : (
        groups.map((group) => (
          <div key={group.date} className="mt-2 flex flex-col">
            <MoneyLabel>
              {dayHeading(group.date, today)}
              {group.spentCents > 0
                ? ` · ${formatEuros(group.spentCents)}`
                : ""}
            </MoneyLabel>
            <ul className="flex flex-col">
              {group.items.map((item) =>
                item.editable ? (
                  <HistoryRow key={item.id} id={item.id} view={item.view} />
                ) : (
                  <li
                    key={item.id}
                    className="flex min-h-14 items-center gap-3 border-b border-border py-1 last:border-b-0"
                  >
                    <RowBody view={item.view} />
                  </li>
                ),
              )}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

/** One section per period shown, newest first, each with its salary and spending. */
function periodSections(
  periods: MoneyPeriod[],
  first: number,
  current: number,
  items: Item[],
  withSalary: boolean,
): Section[] {
  const sections: Section[] = [];
  for (let i = current; i >= first; i--) {
    const period = periods[i];
    if (!period) continue;
    const start = period.startDate;
    const end = periodEnd(periods, i);
    const inPeriod = items.filter(
      (item) =>
        item.occurredOn >= start && (end === null || item.occurredOn < end),
    );
    if (withSalary) inPeriod.push(salaryItem(period));
    sections.push({
      title: `Period ${formatShortDate(start)} → ${end === null ? "now" : formatShortDate(addDays(end, -1))}`,
      spentCents: inPeriod.reduce(
        (sum, item) =>
          item.type === "transaction" && item.kind === "expense"
            ? sum + item.amountCents
            : sum,
        0,
      ),
      items: inPeriod,
    });
  }
  return sections;
}

function salaryItem(period: MoneyPeriod): Item {
  return {
    type: "salary",
    id: `salary-${period.id}`,
    amountCents: period.salaryCents,
    occurredOn: period.startDate,
    editable: false,
    view: {
      title: "Salary",
      detail: "Income · New period started",
      amount: `+${formatEuros(period.salaryCents)}`,
      income: true,
      color: null,
    },
  };
}

const timeFormats = new Map<string, Intl.DateTimeFormat>();

/** "12:40" when it was logged on the day it's for; nothing for a back-dated entry. */
function loggedAt(row: MoneyTransaction, user: AppUser): string | null {
  const logged = new Date(row.createdAt);
  if (dayOf(logged, user.timezone, user.dayStartHour) !== row.occurredOn)
    return null;
  let format = timeFormats.get(user.timezone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: user.timezone,
      hour: "2-digit",
      minute: "2-digit",
    });
    timeFormats.set(user.timezone, format);
  }
  return format.format(logged);
}

function transactionItem(
  row: MoneyTransaction,
  categories: MoneyCategory[],
  user: AppUser,
): Item {
  const category = categories.find((c) => c.id === row.categoryId);
  const time = loggedAt(row, user);
  const income = row.kind === "income";
  const label = income ? "Income" : (category?.name ?? "Other");
  return {
    type: "transaction",
    id: row.id,
    kind: row.kind,
    amountCents: row.amountCents,
    occurredOn: row.occurredOn,
    createdAt: row.createdAt,
    editable: true,
    view: {
      title: row.note ?? label,
      detail: time ? `${label} · ${time}` : label,
      amount: `${income ? "+" : "−"}${formatEuros(row.amountCents)}`,
      income,
      color: income ? null : (category?.color ?? null),
    },
  };
}
