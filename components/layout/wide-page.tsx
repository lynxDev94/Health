import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Page root that marks a page as built for wide screens. Every page is wide from md up
 * now (the (app) shell's container), so the marker no longer changes the width; it
 * stays as the follow-along pages' root (docs/decisions.md).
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
