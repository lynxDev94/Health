import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
    >
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
    </Link>
  );
}
