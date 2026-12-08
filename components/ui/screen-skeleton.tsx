/**
 * Header plus content blocks, for screens that use ScreenHeader (Food, Body & goals).
 * From lg up the first `split` blocks sit in the left column and the rest in the
 * right, like the screens' own two columns.
 */
export function ScreenSkeleton({
  blocks = [56, 120, 120],
  split = blocks.length,
}: {
  blocks?: number[];
  split?: number;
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
      <div className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
        <SkeletonBlocks heights={blocks.slice(0, split)} />
        <SkeletonBlocks heights={blocks.slice(split)} />
      </div>
    </div>
  );
}

function SkeletonBlocks({ heights }: { heights: number[] }) {
  if (heights.length === 0) return null;
  return (
    <div className="contents lg:flex lg:flex-col lg:gap-3.5">
      {heights.map((height, index) => (
        <div
          key={index}
          className="rounded-[18px] bg-muted"
          style={{ height }}
        />
      ))}
    </div>
  );
}
