export type NextGroup = "project" | "tag";

export type NextQuery = {
  group: NextGroup;
  /** tag names */
  tags: readonly string[];
  /** Show completed */
  done: boolean;
};

/** The Next list's URL for a grouping, tag filter and Show completed (defaults left out). */
export function nextHref({ group, tags, done }: NextQuery): string {
  const params = new URLSearchParams();
  if (group === "tag") params.set("group", "tag");
  if (tags.length > 0) params.set("tags", tags.join(","));
  if (done) params.set("done", "1");
  const query = params.toString();
  return query ? `/life/lists/next?${query}` : "/life/lists/next";
}

/** Reads ?group=, ?tags= and ?done= leniently: anything unknown falls back to the default. */
export function parseNextQuery(params: {
  group?: string | string[];
  tags?: string | string[];
  done?: string | string[];
}): NextQuery {
  const tags = (typeof params.tags === "string" ? params.tags : "")
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  return {
    group: params.group === "tag" ? "tag" : "project",
    tags: [...new Set(tags)].slice(0, 20),
    done: params.done === "1",
  };
}
