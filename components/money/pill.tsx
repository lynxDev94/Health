import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

/** A 44 px pill button: light fill when chosen, outlined otherwise (23a chips). */
export function pillClass(selected: boolean): string {
  return cn(
    "flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px]",
    selected
      ? "bg-inverse font-bold text-inverse-foreground"
      : "border border-track font-semibold text-foreground-soft",
  );
}

/** − €value + (23b savings, 23c limits). */
export function Stepper({
  label,
  value,
  onLess,
  onMore,
  lessDisabled,
  moreDisabled,
}: {
  /** what is stepped, for the buttons' names: "Savings", "Groceries limit" */
  label: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
  lessDisabled?: boolean;
  moreDisabled?: boolean;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={`Less ${label.toLowerCase()}`}
        onClick={onLess}
        disabled={lessDisabled}
        className="flex size-11 items-center justify-center rounded-full bg-track disabled:opacity-40"
      >
        <Minus size={18} aria-hidden="true" />
      </button>
      <output
        aria-label={label}
        className="min-w-16 text-center text-base font-bold"
      >
        {value}
      </output>
      <button
        type="button"
        aria-label={`More ${label.toLowerCase()}`}
        onClick={onMore}
        disabled={moreDisabled}
        className="flex size-11 items-center justify-center rounded-full bg-track disabled:opacity-40"
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </span>
  );
}

/** A category's colour dot (the colour is the user's data, one of eight). */
export function ColorDot({
  color,
  size = 8,
}: {
  color: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: color, width: size, height: size }}
      className="inline-block shrink-0 rounded-full"
    />
  );
}
