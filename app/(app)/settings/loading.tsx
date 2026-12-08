/** Settings-shaped placeholder: account header, the goals card, theme and time. */
export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8"
    >
      <div className="flex items-center gap-3.5 lg:col-span-2">
        <div className="size-14 shrink-0 rounded-full bg-muted" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-7 w-40 rounded-cell bg-muted" />
          <div className="h-3.5 w-56 rounded-cell bg-muted" />
        </div>
      </div>
      {[216, 128, 150].map((height, index) => (
        <div key={index} className="flex flex-col gap-2">
          <div className="h-3 w-24 rounded-cell bg-muted" />
          <div className="rounded-[18px] bg-muted" style={{ height }} />
        </div>
      ))}
    </div>
  );
}
