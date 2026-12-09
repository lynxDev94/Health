"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Sheet } from "@/components/workouts/sheet";

const CLOSE_CLASS =
  "flex h-11 items-center gap-1.5 rounded-full bg-muted pr-4 pl-3 text-sm font-semibold";

/**
 * "✕ Close" for re-entered onboarding: back to where it started, saving nothing. With
 * unsaved changes it asks first.
 */
export function CloseStep({ href, dirty }: { href: string; dirty: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  if (!dirty) {
    return (
      <Link href={href} className={CLOSE_CLASS}>
        <X size={18} strokeWidth={2.2} aria-hidden="true" />
        Close
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className={CLOSE_CLASS}
      >
        <X size={18} strokeWidth={2.2} aria-hidden="true" />
        Close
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
            onClick={() => router.push(href)}
            className="h-12 rounded-button bg-destructive font-semibold text-background"
          >
            Discard
          </button>
        </div>
      </Sheet>
    </>
  );
}
