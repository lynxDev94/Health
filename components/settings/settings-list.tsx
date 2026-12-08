import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** A labelled group of settings (design 13: "GOALS & TARGETS", "THEME", ...). */
export function SettingsGroup({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h2
        id={id}
        className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The card that holds a group's rows; rows are separated by a hairline. */
export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-[18px] bg-surface px-3.5 py-0.5 [&>*+*]:border-t [&>*+*]:border-border">
      {children}
    </div>
  );
}

/** A row that opens another screen, with a short summary on the right. */
export function SettingsLink({
  href,
  label,
  summary,
  prefetch,
}: {
  href: string;
  label: string;
  summary?: string | null;
  /** false for rarely opened screens, so Settings doesn't prefetch them */
  prefetch?: false;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className="flex min-h-13 items-center gap-3 text-foreground"
    >
      <span className="shrink-0 text-[15px] whitespace-nowrap">{label}</span>
      {/* Always rendered so the chevron stays right-aligned without a summary. */}
      <span className="min-w-0 flex-1 truncate text-right text-[13px] text-muted-foreground">
        {summary}
      </span>
      <ChevronRight
        size={16}
        strokeWidth={2.2}
        aria-hidden="true"
        className="shrink-0 text-border-strong"
      />
    </Link>
  );
}
