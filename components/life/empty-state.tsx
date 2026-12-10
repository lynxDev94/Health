import type { ReactNode } from "react";

/** A list's "nothing here" line. Its own file so client components can use it. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[20px] bg-surface p-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
