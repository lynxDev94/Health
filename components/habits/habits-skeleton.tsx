export function HabitsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading habits"
      className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8"
    >
      <div className="h-11 w-2/3 animate-pulse rounded-xl bg-muted lg:col-span-2" />
      <div className="h-40 animate-pulse rounded-card bg-surface" />
      <div className="h-48 animate-pulse rounded-[18px] bg-surface" />
      <div className="h-28 animate-pulse rounded-[18px] bg-surface" />
    </div>
  );
}
