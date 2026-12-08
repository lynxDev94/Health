export function WorkoutsSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3.5">
      <div className="h-11 w-2/3 animate-pulse rounded-xl bg-muted" />
      <div className="h-40 animate-pulse rounded-card bg-surface" />
      <div className="h-48 animate-pulse rounded-[18px] bg-surface" />
    </div>
  );
}
