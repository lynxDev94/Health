"use client";

import { AlertTriangle, Check, X } from "lucide-react";
import { useState } from "react";

import { VERDICT_LABELS } from "@/lib/planning/constants";
import {
  type RowVerdict,
  type SwapMinutes,
  type SwapRow,
  verdictAt,
} from "@/lib/planning/swap-rows";
import { TYPE_DOT } from "@/lib/planning/type-styles";
import { SWAP_MINUTES } from "@/lib/rules/planning/swap-options";
import type { CheckStatus, Verdict } from "@/lib/rules/planning/swap-verdict";
import { cn } from "@/lib/utils";

import { SwapActions } from "./swap-actions";

type SwapChooserProps = {
  date: string;
  rows: SwapRow[];
  initial: { option: string | null; minutes: SwapMinutes };
};

const BADGE: Record<Verdict, string> = {
  ok: "text-foreground",
  ok_with_change: "text-warning",
  bad: "text-destructive",
};

const VERDICT_ICON: Record<Verdict, typeof Check> = {
  ok: Check,
  ok_with_change: AlertTriangle,
  bad: X,
};

const STATUS_ICON: Record<CheckStatus, typeof Check> = {
  ok: Check,
  warn: AlertTriangle,
  bad: X,
};

const STATUS_LABEL: Record<CheckStatus, string> = {
  ok: "ok",
  warn: "warning",
  bad: "problem",
};

const STATUS_TONE: Record<CheckStatus, string> = {
  ok: "text-foreground",
  warn: "text-warning",
  bad: "text-destructive",
};

/** 07a without the "why" step: every option shows its verdict; choosing one applies it. */
export function SwapChooser({ date, rows, initial }: SwapChooserProps) {
  const [selected, setSelected] = useState<string | null>(initial.option);
  const [minutes, setMinutes] = useState<SwapMinutes>(initial.minutes);

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          TIME I HAVE
        </legend>
        <div className="grid grid-cols-4 gap-1.5 lg:max-w-xl">
          {SWAP_MINUTES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={minutes === m}
              onClick={() => setMinutes(m)}
              className={cn(
                "min-h-11 rounded-full border px-3 text-[13px] font-semibold whitespace-nowrap",
                minutes === m
                  ? "border-inverse bg-inverse text-inverse-foreground"
                  : "border-track",
              )}
            >
              {m} min
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          INSTEAD, DO
        </legend>
        <ul className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-3">
          {rows.map((row) => (
            <OptionRow
              key={row.key}
              date={date}
              row={row}
              minutes={minutes}
              selected={selected === row.key}
              onSelect={() => setSelected(row.key)}
            />
          ))}
        </ul>
      </fieldset>
    </div>
  );
}

function OptionRow({
  date,
  row,
  minutes,
  selected,
  onSelect,
}: {
  date: string;
  row: SwapRow;
  minutes: SwapMinutes;
  selected: boolean;
  onSelect: () => void;
}) {
  const verdict = verdictAt(row, minutes);
  // A "Not possible" row has nothing to open: its reason is already on the row.
  const open = selected && verdict.ok;
  const detailsId = `swap-${row.key.replace(/[^a-z0-9]/gi, "-")}`;
  return (
    <li
      className={cn(
        "rounded-2xl border bg-surface",
        open ? "border-primary lg:col-span-2" : "border-track",
      )}
    >
      <label className="flex min-h-16 cursor-pointer flex-col gap-1 p-4 has-[:focus-visible]:rounded-2xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
        <input
          type="radio"
          name="option"
          value={row.key}
          checked={selected}
          onChange={onSelect}
          aria-controls={open ? detailsId : undefined}
          className="sr-only"
        />
        <span className="flex items-center gap-2">
          {row.type ? (
            <span
              aria-hidden="true"
              className={cn(
                "size-2.5 shrink-0 rounded-full",
                TYPE_DOT[row.type],
              )}
            />
          ) : null}
          <span className="min-w-0 truncate text-[15px] font-bold">
            {row.label}
          </span>
          <VerdictBadge verdict={verdict} />
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {row.subtitle}
        </span>
        <span className="line-clamp-2 text-[13px] text-foreground-soft">
          {verdict.ok ? verdict.summary : verdict.problem}
        </span>
      </label>
      {open ? (
        <div
          id={detailsId}
          className="flex flex-col gap-3 border-t border-border p-4"
        >
          <ul className="flex flex-col gap-2">
            {verdict.lines.map((line) => {
              const Icon = STATUS_ICON[line.status];
              return (
                <li key={line.key} className="flex items-start gap-2.5 text-sm">
                  <Icon
                    size={16}
                    strokeWidth={2.5}
                    aria-label={STATUS_LABEL[line.status]}
                    className={cn("mt-0.5 shrink-0", STATUS_TONE[line.status])}
                  />
                  <span>
                    <b>{line.label}</b>
                    <span className="text-muted-foreground">
                      {" "}
                      · {line.detail}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          {verdict.changes.map((change) => (
            <p key={change.id} className="rounded-[14px] bg-muted p-3 text-sm">
              <b>Suggested change:</b> {change.text}
            </p>
          ))}
          <SwapActions
            input={{ date, choice: row.choice, reason: null, minutes }}
            verdict={verdict.verdict}
            changeDay={verdict.changeDay}
          />
        </div>
      ) : null}
    </li>
  );
}

function VerdictBadge({ verdict }: { verdict: RowVerdict }) {
  if (!verdict.ok) {
    return (
      <span className="ml-auto shrink-0 text-xs font-bold whitespace-nowrap text-muted-foreground">
        Not possible
      </span>
    );
  }
  const Icon = VERDICT_ICON[verdict.verdict];
  return (
    <span
      className={cn(
        "ml-auto flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap",
        BADGE[verdict.verdict],
      )}
    >
      <Icon size={14} strokeWidth={2.5} aria-hidden="true" />
      {VERDICT_LABELS[verdict.verdict]}
    </span>
  );
}
