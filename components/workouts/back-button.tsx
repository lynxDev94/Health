"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";

/** Goes back in history (e.g. to the workout), or to `fallback` on a fresh page load. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() =>
        window.history.length > 1 ? router.back() : router.push(fallback)
      }
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
    >
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}
