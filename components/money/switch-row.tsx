"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/** A labelled on/off row (24b "Amount varies", 24d "Share of savings on payday"). */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-[14px] bg-muted px-3.5 py-2">
      <span className="flex flex-1 flex-col">
        <span id={`${id}-label`} className="text-[15px] font-semibold">
          {label}
        </span>
        {hint ? (
          <span id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className="flex h-11 w-15 shrink-0 items-center disabled:opacity-60"
      >
        <span
          className={cn(
            "flex h-7.5 w-13 items-center rounded-full p-0.75 transition-colors",
            checked ? "justify-end bg-primary" : "bg-track",
          )}
        >
          <span className="size-6 rounded-full bg-foreground" />
        </span>
      </button>
    </div>
  );
}
