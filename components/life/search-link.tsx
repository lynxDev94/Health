import Link from "next/link";

import { SearchIcon } from "@/components/icons";

/** The round search button in Life's headers. */
export function SearchLink() {
  return (
    <Link
      href="/life/search"
      aria-label="Search"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
    >
      <SearchIcon size={20} />
    </Link>
  );
}
