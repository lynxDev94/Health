import { ChevronLeft, X } from "lucide-react";
import Link from "next/link";

export function ScreenHeader({
  title,
  href,
  icon = "back",
  label = icon === "close" ? "Close" : "Back",
  action,
}: {
  title: string;
  href: string;
  icon?: "back" | "close";
  label?: string;
  action?: React.ReactNode;
}) {
  const Icon = icon === "close" ? X : ChevronLeft;
  return (
    <header className="flex items-center justify-between gap-2">
      <Link
        href={href}
        aria-label={label}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
      >
        <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
      </Link>
      <h1 className="truncate font-display text-[28px] font-extrabold tracking-[0.04em] uppercase">
        {title}
      </h1>
      {action ?? <span className="size-11 shrink-0" aria-hidden="true" />}
    </header>
  );
}
