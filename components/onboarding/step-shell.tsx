import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const TOTAL_STEPS = 4;

/** Onboarding step frame: back, "Step n of 4", progress, title, and a sticky button. */
export function StepShell({
  step,
  backHref,
  title,
  subtitle,
  error,
  submitLabel,
  pending,
  children,
}: {
  step: number;
  backHref: string | null;
  title: string;
  subtitle: string;
  error?: string;
  submitLabel: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-col gap-4.5">
        <div className="flex items-center justify-between">
          {backHref ? (
            <Link
              href={backHref}
              aria-label="Back"
              className="flex size-11 items-center justify-center rounded-full bg-muted"
            >
              <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            </Link>
          ) : (
            <span className="size-11" aria-hidden="true" />
          )}
          <span className="text-[13px] text-muted-foreground">
            Step {step} of {TOTAL_STEPS}
          </span>
          <span className="size-11" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.25 rounded-full",
                i < step ? "bg-primary" : "bg-track",
              )}
            />
          ))}
        </div>
        <div>
          <h1 className="font-display text-[40px] leading-[0.95] font-extrabold uppercase">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {children}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-muted bg-background px-5 pt-3.5 pb-[calc(1.375rem+env(safe-area-inset-bottom))] md:static md:mt-6 md:border-t-0 md:bg-transparent md:p-0">
        <button
          type="submit"
          disabled={pending}
          className="mx-auto block h-13.5 w-full max-w-md rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-60 md:max-w-none"
        >
          {pending ? "SAVING…" : submitLabel}
        </button>
      </div>
    </>
  );
}
