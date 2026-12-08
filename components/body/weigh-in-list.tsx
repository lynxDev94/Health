"use client";

import { useOptimistic, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { deleteWeighIn } from "@/app/(app)/body/actions";

type Row = {
  id: string;
  date: string;
  weightKg: number;
  waistCm: number | null;
};

const label = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00Z`));

/** Recent weigh-ins, newest first, each removable with a second tap. */
export function WeighInList({ rows }: { rows: Row[] }) {
  return (
    <ul className="rounded-[18px] bg-surface px-3.5 py-0.5">
      {rows.map((row) => (
        <WeighInRow key={row.id} row={row} />
      ))}
    </ul>
  );
}

function WeighInRow({ row }: { row: Row }) {
  const [confirm, setConfirm] = useState(false);
  const { pending, error, run } = useAction();
  const [deleted, setDeleted] = useOptimistic(false);
  if (deleted) return null;
  return (
    <li className="flex min-h-12 flex-wrap items-center gap-3 border-b border-border last:border-b-0">
      <span className="flex-1 text-sm">{label(row.date)}</span>
      <span className="text-sm font-semibold">
        {row.weightKg} kg{row.waistCm === null ? "" : ` · ${row.waistCm} cm`}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm) return setConfirm(true);
          run(
            () => deleteWeighIn(row.id),
            undefined,
            () => setDeleted(true),
          );
        }}
        onBlur={() => setConfirm(false)}
        className={
          confirm
            ? "h-11 text-xs font-bold text-destructive"
            : "h-11 text-xs font-semibold text-muted-foreground"
        }
      >
        {confirm ? "Delete?" : "Delete"}
      </button>
      {error ? (
        <p className="w-full text-xs text-destructive">{error}</p>
      ) : null}
    </li>
  );
}
