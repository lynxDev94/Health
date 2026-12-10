"use client";

import { ScanLine } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import {
  clearScanDraft,
  readScanDraft,
  scanDraftSnapshot,
  subscribeScanDraft,
} from "@/lib/food/scan/draft";

/**
 * Add food, when a scan result was left unlogged: "Resume last scan · Discard". The scan
 * screen never reopens it by itself.
 */
export function ScanDraftBanner({ userId }: { userId: string }) {
  const raw = useSyncExternalStore(
    subscribeScanDraft,
    () => scanDraftSnapshot(),
    () => null,
  );
  const draft = readScanDraft(raw, userId);
  if (!draft) return null;
  const count = draft.items.length;

  return (
    <section
      aria-label="Last scan"
      className="flex items-center gap-2 rounded-[18px] bg-surface py-1.5 pr-1.5 pl-3.5"
    >
      <ScanLine
        size={18}
        aria-hidden="true"
        className="shrink-0 text-primary-text"
      />
      <p className="min-w-0 flex-1 truncate text-sm">
        Last scan: {count} {count === 1 ? "item" : "items"}, not logged
      </p>
      <Link
        href={`/food/new/scan?kind=${draft.kind}&date=${draft.date}&meal=${draft.mealType}&resume=1`}
        className="flex h-11 shrink-0 items-center rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground"
      >
        Resume last scan
      </Link>
      <button
        type="button"
        onClick={() => clearScanDraft()}
        aria-label="Discard last scan"
        className="flex h-11 shrink-0 items-center px-2.5 text-sm font-semibold text-muted-foreground"
      >
        Discard
      </button>
    </section>
  );
}
