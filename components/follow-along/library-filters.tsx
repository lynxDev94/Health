import Link from "next/link";

import {
  KIND_LABELS,
  LEVEL_LABELS,
  VIDEO_KINDS,
  VIDEO_LEVELS,
} from "@/lib/follow-along/types";
import {
  LENGTHS,
  LENGTH_LABELS,
  type LibraryFilters,
  filtersQuery,
} from "@/lib/rules/follow-along/library";
import { cn } from "@/lib/utils";

type Group<K extends keyof LibraryFilters> = {
  key: K;
  label: string;
  any: string;
  options: readonly { value: NonNullable<LibraryFilters[K]>; label: string }[];
};

const GROUPS = [
  {
    key: "kind",
    label: "Type",
    any: "All types",
    options: VIDEO_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] })),
  } satisfies Group<"kind">,
  {
    key: "length",
    label: "Length",
    any: "Any length",
    options: LENGTHS.map((l) => ({ value: l, label: LENGTH_LABELS[l] })),
  } satisfies Group<"length">,
  {
    key: "level",
    label: "Level",
    any: "Any level",
    options: VIDEO_LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })),
  } satisfies Group<"level">,
];

/** Filter chips as links: the URL holds the filters, so back and reload keep them. */
export function LibraryFilterBar({ filters }: { filters: LibraryFilters }) {
  return (
    <div className="flex flex-col gap-2">
      {GROUPS.map((group) => (
        <nav
          key={group.key}
          aria-label={group.label}
          className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0"
        >
          <ul className="flex w-max gap-1.5">
            {[{ value: null, label: group.any }, ...group.options].map(
              (option) => {
                const selected = filters[group.key] === option.value;
                return (
                  <li key={option.label}>
                    <Link
                      href={`/train/follow-along${filtersQuery({ ...filters, [group.key]: option.value })}`}
                      aria-current={selected ? "true" : undefined}
                      scroll={false}
                      className={cn(
                        "flex h-11 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-track text-foreground-soft",
                      )}
                    >
                      {option.label}
                    </Link>
                  </li>
                );
              },
            )}
          </ul>
        </nav>
      ))}
    </div>
  );
}
