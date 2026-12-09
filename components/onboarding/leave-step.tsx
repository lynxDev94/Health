"use client";

import { ChevronLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Sheet } from "@/components/workouts/sheet";
import { cn } from "@/lib/utils";

const ICONS = { back: ChevronLeft, close: X };

/**
 * "‹ Back" or "✕ Close" in re-entered onboarding: leaves the step without saving. With
 * unsaved changes it asks first; Discard replaces the step in history, so browser Back
 * can't bring the discarded answers back.
 */
export function LeaveStep({
  href,
  label,
  icon,
  dirty,
  pending,
}: {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  dirty: boolean;
  /** a save is in flight: leaving now would be overridden by its redirect */
  pending: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const Icon = ICONS[icon];
  const className = cn(
    "flex h-11 items-center gap-1 rounded-full bg-muted text-sm font-semibold",
    icon === "back" ? "pr-4 pl-2.5" : "gap-1.5 pr-4 pl-3",
    pending && "pointer-events-none opacity-60",
  );
  const content = (
    <>
      <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
      {label}
    </>
  );

  if (!dirty) {
    return (
      <Link
        href={href}
        aria-disabled={pending || undefined}
        tabIndex={pending ? -1 : undefined}
        className={className}
      >
        {content}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAsking(true)}
        className={className}
      >
        {content}
      </button>
      <Sheet
        open={asking}
        onClose={() => setAsking(false)}
        title="Discard changes?"
        subtitle="What you changed on this step won't be saved."
      >
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setAsking(false)}
            className="h-12 rounded-button bg-muted font-semibold"
          >
            Keep editing
          </button>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              router.replace(href);
            }}
            className="h-12 rounded-button border border-destructive font-semibold text-destructive"
          >
            Discard
          </button>
        </div>
      </Sheet>
    </>
  );
}
