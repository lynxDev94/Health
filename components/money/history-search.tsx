"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { SearchIcon } from "@/components/icons";

/** Waits this long after typing before the list is searched. */
const DEBOUNCE_MS = 300;

/** History's search: note or amount, kept in the URL (?q=) with the category filter. */
export function HistorySearch({
  query,
  categoryId,
}: {
  query: string;
  categoryId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(query);
  const [typing, setTyping] = useState(false);
  const [shownQuery, setShownQuery] = useState(query);
  // The address changed from elsewhere (bottom bar, header search): show its query.
  if (query !== shownQuery) {
    setShownQuery(query);
    if (!typing && query !== value.trim()) setValue(query);
  }
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The header's search button opens History at #search.
  useEffect(() => {
    if (location.hash === "#search") input.current?.focus();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function search(next: string) {
    setValue(next);
    setTyping(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      const params = new URLSearchParams();
      if (next.trim()) params.set("q", next.trim());
      if (categoryId) params.set("cat", categoryId);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, DEBOUNCE_MS);
  }

  return (
    <div className="relative">
      <SearchIcon
        size={18}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={input}
        id="search"
        type="search"
        aria-label="Search notes or amounts"
        placeholder="Search notes or amounts"
        value={value}
        maxLength={100}
        onChange={(event) => search(event.target.value)}
        className="h-11 w-full rounded-[14px] bg-muted pr-3 pl-9.5 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/60"
      />
    </div>
  );
}
