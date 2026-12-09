"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import type { Reentry } from "@/lib/profile/onboarding";
import { cn } from "@/lib/utils";

import { LeaveStep } from "./leave-step";

const TOTAL_STEPS = 4;

const BUTTON_CLASS =
  "h-13.5 rounded-button font-display text-[22px] font-extrabold tracking-[0.04em] disabled:opacity-60";

type Intent = "save" | "continue";

/**
 * Onboarding step frame: back, "Step n of 4", progress, title, and a sticky button.
 * Re-entered from Settings it adds "✕ Close" and a "Save" that saves just this step.
 */
export function StepShell({
  step,
  backHref,
  title,
  subtitle,
  error,
  submitLabel,
  pending,
  reentry = null,
  dirty = false,
  children,
}: {
  step: number;
  backHref: string | null;
  title: string;
  subtitle: string;
  error?: string;
  submitLabel: string;
  pending: boolean;
  reentry?: Reentry | null;
  /** something on this step changed since it opened (Back and Close ask first) */
  dirty?: boolean;
  children: ReactNode;
}) {
  const isLast = step === TOTAL_STEPS;
  // Which button was pressed, so "SAVING…" shows on that one.
  const [intent, setIntent] = useState<Intent>("continue");
  const label = (own: Intent, idle: string) =>
    pending && intent === own ? "SAVING…" : idle;

  return (
    <>
      <div className="flex flex-col gap-4.5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
          <div className="justify-self-start">
            {backHref ? (
              reentry ? (
                <LeaveStep
                  href={backHref}
                  label="Back"
                  icon="back"
                  dirty={dirty}
                  pending={pending}
                />
              ) : (
                <Link
                  href={backHref}
                  aria-label="Back"
                  className="flex size-11 items-center justify-center rounded-full bg-muted"
                >
                  <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
                </Link>
              )
            ) : (
              <span className="block size-11" aria-hidden="true" />
            )}
          </div>
          <span className="text-[13px] text-muted-foreground">
            Step {step} of {TOTAL_STEPS}
          </span>
          <div className="justify-self-end">
            {reentry ? (
              <LeaveStep
                href={reentry.returnTo}
                label="Close"
                icon="close"
                dirty={dirty}
                pending={pending}
              />
            ) : (
              <span className="block size-11" aria-hidden="true" />
            )}
          </div>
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
        {reentry ? (
          <input type="hidden" name="from" value={reentry.returnTo} />
        ) : null}
        <div
          className={cn(
            "mx-auto grid w-full max-w-md gap-2.5 md:max-w-none",
            reentry && !isLast && "grid-cols-2",
          )}
        >
          {reentry && !isLast ? (
            <button
              type="submit"
              name="intent"
              value="save"
              disabled={pending}
              onClick={() => setIntent("save")}
              className={cn(BUTTON_CLASS, "bg-muted")}
            >
              {label("save", "SAVE")}
            </button>
          ) : null}
          <button
            type="submit"
            name="intent"
            value={reentry && isLast ? "save" : "continue"}
            disabled={pending}
            onClick={() => setIntent(reentry && isLast ? "save" : "continue")}
            className={cn(BUTTON_CLASS, "bg-primary text-primary-foreground")}
          >
            {label(
              reentry && isLast ? "save" : "continue",
              reentry && isLast ? "SAVE" : submitLabel,
            )}
          </button>
        </div>
      </div>
    </>
  );
}
