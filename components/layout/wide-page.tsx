import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Marks a page as built for wide screens: from md up the app shell gives it a wider
 * column (see `wide-page` in globals.css and the (app) layout). Phones are unchanged.
 * When the desktop phase makes wide the default, the shell flips its rule and pages
 * that already use this keep working as they are (docs/decisions.md).
 */
export function WidePage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-page-width="wide"
      className={cn("flex flex-col gap-6", className)}
    >
      {children}
    </div>
  );
}
