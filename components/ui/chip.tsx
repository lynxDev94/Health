import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type ChipProps = {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  /** inverse: single choice (light fill); primary: multi-select (accent fill) */
  tone?: "inverse" | "primary";
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

/** A pill-shaped radio or checkbox (a real input inside a label), at least 44 px tall. */
export function Chip({
  type,
  name,
  value,
  defaultChecked,
  checked,
  onChange,
  tone = type === "radio" ? "inverse" : "primary",
  disabled,
  className,
  children,
}: ChipProps) {
  // A controlled chip is styled from its state: iOS Safari doesn't
  // always restyle :has(:checked) when React changes `checked`, which left no chip
  // looking selected. An uncontrolled chip (in a form) still follows the input.
  const controlled = checked !== undefined;
  return (
    <label
      className={cn(
        "flex h-11 cursor-pointer items-center justify-center rounded-full border border-track px-3.5 text-[13px] font-semibold text-foreground-soft select-none has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
        controlled
          ? checked && "border-transparent font-bold"
          : "has-[:checked]:border-transparent has-[:checked]:font-bold",
        controlled
          ? checked &&
              (tone === "inverse"
                ? "bg-inverse text-inverse-foreground"
                : "bg-primary text-primary-foreground")
          : tone === "inverse"
            ? "has-[:checked]:bg-inverse has-[:checked]:text-inverse-foreground"
            : "has-[:checked]:bg-primary has-[:checked]:text-primary-foreground",
        className,
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        checked={checked}
        disabled={disabled}
        onChange={
          onChange ? (event) => onChange(event.target.checked) : undefined
        }
        className="sr-only"
      />
      {children}
    </label>
  );
}

export function ChipGroup({
  legend,
  error,
  children,
}: {
  legend: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
      <FieldError message={error} />
    </fieldset>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}
