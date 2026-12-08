import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * Two columns from lg up. Below lg both wrappers are `display: contents`: their
 * children stay direct children of the page column, in the same order and with the
 * page's own gaps, so phones and iPad portrait look exactly as without them.
 */

export function Columns({
  children,
  className,
}: {
  children: ReactNode;
  /** e.g. a different column split: `lg:grid-cols-[22rem_minmax(0,1fr)]` */
  className?: string;
}) {
  return (
    <div
      className={cn(
        "contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Column({
  children,
  className,
}: {
  children: ReactNode;
  /** the column's gap or position, e.g. `lg:gap-7` or `lg:sticky lg:top-8` */
  className?: string;
}) {
  return (
    <div
      className={cn(
        "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
