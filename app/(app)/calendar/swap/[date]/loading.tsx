export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading calendar"
      className="flex flex-col gap-3.5"
    >
      <div className="h-11 w-48 animate-pulse rounded-xl bg-muted" />
      <div className="h-11 animate-pulse rounded-xl bg-muted" />
      <div className="h-[150px] animate-pulse rounded-[18px] bg-muted" />
      <div className="h-[380px] animate-pulse rounded-[18px] bg-muted" />
    </div>
  );
}
