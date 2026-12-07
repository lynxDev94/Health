import type { ReactNode } from "react";

export function SectionLabel({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
    >
      {children}
    </h2>
  );
}
