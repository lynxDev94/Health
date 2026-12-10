// Sized like the Today layout so streamed content does not shift the page.
export function TodaySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-x-8"
    >
      {/* Space title ("HEALTH ▾"), then the date and week line. */}
      <div className="h-11 w-40 rounded-cell bg-muted lg:col-span-2" />
      <div className="h-6 w-2/3 rounded-cell bg-muted lg:col-span-2" />
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <div className="h-[58px] w-3/4 rounded-cell bg-muted md:h-[72px]" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-7 rounded-cell bg-muted" />
          <div className="h-7 rounded-cell bg-muted" />
        </div>
        <div className="mt-1 h-14 rounded-button bg-muted" />
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <div className="h-[198px] rounded-card bg-muted" />
        <div className="h-[150px] rounded-card bg-muted" />
      </div>
    </div>
  );
}
