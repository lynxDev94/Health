import { redirect } from "next/navigation";

/**
 * The verdict now shows on the swap screen itself; old links (bookmarks, history) land
 * there with the same choice preselected.
 */
export default async function SwapVerdictRedirect({
  params,
  searchParams,
}: PageProps<"/calendar/swap/[date]/verdict">) {
  const { date } = await params;
  const query = await searchParams;
  const keep = new URLSearchParams();
  for (const key of ["option", "minutes"] as const) {
    const value = query[key];
    if (typeof value === "string") keep.set(key, value);
  }
  const search = keep.toString();
  redirect(
    `/calendar/swap/${encodeURIComponent(date)}${search ? `?${search}` : ""}`,
  );
}
