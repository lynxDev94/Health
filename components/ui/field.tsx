import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

import { FieldError } from "./chip";

export const inputClass =
  "h-12.5 w-full rounded-[14px] border border-track bg-surface px-3.5 text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/60 aria-invalid:border-destructive";

export function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        {label}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

/** A text input with an optional unit shown inside on the right ("kg", "cm"). */
export function UnitInput({
  unit,
  className,
  ...props
}: ComponentProps<"input"> & { unit?: string }) {
  return (
    <div className="relative">
      <input
        {...props}
        className={cn(inputClass, unit ? "pr-12" : undefined, className)}
      />
      {unit ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground"
        >
          {unit}
        </span>
      ) : null}
    </div>
  );
}
