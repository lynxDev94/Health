import type { ReactNode } from "react";

/** Small caps label above a group ("CATEGORIES", "WHEN"). */
export function MoneyLabel({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <span
      id={id}
      className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
    >
      {children}
    </span>
  );
}
