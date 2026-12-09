import Link from "next/link";

import { cn } from "@/lib/utils";

const TABS = [
  { id: "day", label: "Day", href: "/food" },
  { id: "trends", label: "Trends", href: "/food?view=trends" },
] as const;

/** Day | Trends: links, so Back and reload keep the tab. */
export function FoodLogTabs({ active }: { active: "day" | "trends" }) {
  return (
    <nav aria-label="Food log view">
      <ul className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1 lg:max-w-sm">
        {TABS.map((tab) => (
          <li key={tab.id}>
            <SegmentLink href={tab.href} current={tab.id === active}>
              {tab.label}
            </SegmentLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One option of a segmented control that navigates (aria-current marks the chosen one). */
export function SegmentLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-11 items-center justify-center rounded-full px-3 text-sm font-semibold",
        current ? "bg-inverse text-inverse-foreground" : "text-foreground-soft",
      )}
    >
      {children}
    </Link>
  );
}
