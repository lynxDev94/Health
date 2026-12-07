import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function BrandTile({
  children,
  tone = "primary",
}: {
  children: ReactNode;
  tone?: "primary" | "muted";
}) {
  return (
    <span
      className={cn(
        "flex size-14 items-center justify-center rounded-button",
        tone === "primary"
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-foreground",
      )}
    >
      {children}
    </span>
  );
}
