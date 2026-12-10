import type { ReactNode } from "react";

/** Placeholder for a Life screen that ships in a later step, so its nav link has a page. */
export function ComingSoon({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col items-start gap-3 rounded-card bg-surface p-4 md:max-w-2xl md:p-6">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-primary-text">
        {icon}
      </span>
      <h2 className="font-display text-2xl font-extrabold uppercase">
        {title}
      </h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {children}
      </p>
    </section>
  );
}
