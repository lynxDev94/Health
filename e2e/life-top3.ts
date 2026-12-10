import type { BrowserContext } from "@playwright/test";

/**
 * Marks today's "Pick today's 3" prompt as already shown, so Focus doesn't open the
 * sheet by itself (a modal) in specs about something else. The e2e user's day is the
 * UTC date (day start 00:00, see e2e_seed.sql).
 */
export async function skipTop3Prompt(
  context: BrowserContext,
  baseURL: string | undefined,
): Promise<void> {
  if (!baseURL) throw new Error("baseURL is required.");
  await context.addCookies([
    {
      name: "life_top3_asked",
      value: new Date().toISOString().slice(0, 10),
      url: `${baseURL}/life`,
    },
  ]);
}
