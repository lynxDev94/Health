import { SwapIcon } from "@/components/icons";
import type { TodayPlaceholder } from "@/lib/placeholder/today";

type SessionCardProps = { session: TodayPlaceholder["session"] };

export function SessionCard({ session }: SessionCardProps) {
  return (
    <section
      aria-label="Today's session"
      className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold tracking-[0.1em] uppercase">
          Today · {session.type} · {session.minutes} min
        </span>
        <button
          type="button"
          aria-disabled="true"
          aria-label="Swap session"
          className="flex h-11 items-center gap-1.5 rounded-full border-2 border-primary-foreground px-3.5 text-[13px] font-semibold"
        >
          <SwapIcon size={16} strokeWidth={2.2} />
          Swap
        </button>
      </div>
      <h2 className="font-display text-5xl leading-[0.9] font-extrabold uppercase">
        {session.title}
      </h2>
      <p className="text-sm font-medium">{session.summary}</p>
      <button
        type="button"
        aria-disabled="true"
        className="h-13 rounded-button bg-primary-foreground text-base font-semibold text-primary"
      >
        Start workout
      </button>
    </section>
  );
}
