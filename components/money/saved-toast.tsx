"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { deleteTransaction } from "@/app/(app)/money/actions";
import { showUndoToast } from "@/components/ui/undo-toast";

/**
 * After Add expense lands on Home (?saved=<id>): "Saved: €23.40 · Groceries" with Undo,
 * once, and the address without the parameter.
 */
export function SavedToast({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    showUndoToast(`Saved: ${label}`, () => deleteTransaction(id));
    router.replace(pathname, { scroll: false });
  }, [id, label, pathname, router]);

  return null;
}
