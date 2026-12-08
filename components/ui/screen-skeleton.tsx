/** Header plus content blocks, for screens that use ScreenHeader (Food, Body & goals). */
export function ScreenSkeleton({
  blocks = [56, 120, 120],
}: {
  blocks?: number[];
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-3.5"
    >
      <div className="flex h-11 items-center justify-between">
        <div className="h-7 w-40 rounded-cell bg-muted" />
        <div className="size-11 rounded-full bg-muted" />
      </div>
      {blocks.map((height, index) => (
        <div
          key={index}
          className="rounded-[18px] bg-muted"
          style={{ height }}
        />
      ))}
    </div>
  );
}
