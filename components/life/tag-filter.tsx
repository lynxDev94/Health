"use client";

import { ChevronDown, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/workouts/sheet";
import { tagLabel } from "@/lib/life/tag-label";
import { nextHref, type NextQuery } from "@/lib/life/next-href";

/**
 * Next's "All tags ▾" (17b): a sheet of tags; Show applies them to the URL (?tags=),
 * so the filtered list renders on the server and survives Back.
 */
export function TagFilter({
  tags,
  query,
}: {
  /** tag names */
  tags: string[];
  /** the current grouping, tags (lower case) and Show completed */
  query: NextQuery;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<readonly string[]>(query.tags);
  const router = useRouter();
  const group = useId();
  const label =
    query.tags.length === 0 ? "All tags" : query.tags.map(tagLabel).join(", ");

  function apply(next: readonly string[]) {
    setOpen(false);
    router.push(nextHref({ ...query, tags: next }));
  }

  function toggle(tag: string, on: boolean) {
    const key = tag.toLowerCase();
    setPicked((current) =>
      on ? [...current, key] : current.filter((t) => t !== key),
    );
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setPicked(query.tags);
          setOpen(true);
        }}
        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-track px-3.5 text-sm font-semibold"
      >
        <Tag size={16} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filter by tag">
        {tags.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tags yet. Add them in a task&apos;s details.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Chip
                key={tag}
                type="checkbox"
                name={`${group}-tag`}
                value={tag}
                checked={picked.includes(tag.toLowerCase())}
                onChange={(on) => toggle(tag, on)}
              >
                {tagLabel(tag)}
              </Chip>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => apply(picked)}
          className="h-14 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase"
        >
          Show tasks
        </button>
        {query.tags.length > 0 ? (
          <button
            type="button"
            onClick={() => apply([])}
            className="h-11 text-[15px] font-semibold text-muted-foreground"
          >
            Clear filter
          </button>
        ) : null}
      </Sheet>
    </>
  );
}
